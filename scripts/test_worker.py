"""The Worker's answers for the clips under /video/ (src/worker.js), run in Node
against a stand-in for the site's files."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

WORKER = Path(__file__).resolve().parent.parent / 'src' / 'worker.js'

# The stand-in clip's bytes (see DRIVER).
FILE = [i % 251 for i in range(1000)]

# Imports the Worker, hands it each request in turn and prints what it
# answered. The stand-in for the static assets keeps the clips under /clips/,
# where the Worker must look for what is asked for under /video/. It refuses a
# Range header, as the Worker must ask for the whole file, and GitHub must not
# be asked at all.
# It hands the file over in pieces of uneven size, as a stream, and counts how
# much of it was read. Node has no FixedLengthStream, so it is given one that
# fails, as the Workers runtime's does, when the bytes are not as many as said.
DRIVER = r'''
const [, workerUrl, casesJson] = process.argv;
globalThis.fetch = () => { throw new Error('asked GitHub'); };
globalThis.FixedLengthStream = class extends TransformStream {
  constructor(length) {
    let seen = 0;
    super({
      transform(chunk, controller) { seen += chunk.byteLength; controller.enqueue(chunk); },
      flush() { if (seen !== length) throw new Error(`${seen} bytes sent for a Content-Length of ${length}`); },
    });
  }
};
const worker = (await import(workerUrl)).default;
const file = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
const PIECES = [1, 1, 298, 100, 350, 250];
let read = 0;
const pieces = () => {
  let i = 0;
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (i === PIECES.length) return controller.close();
      const piece = file.subarray(at, at + PIECES[i]);
      at += PIECES[i++];
      read += piece.length;
      controller.enqueue(piece);
    },
  }, { highWaterMark: 0 });
};
const env = { ASSETS: { async fetch(request) {
  if (request.headers.has('range')) throw new Error('Range reached the assets');
  const path = new URL(request.url).pathname;
  if (path === '/clips/clip.mp4')
    return new Response(pieces(), { headers: { 'Content-Type': 'video/mp4', 'Content-Length': '1000', ETag: '"abc"' } });
  if (path === '/clips/unsized.mp4')
    return new Response(pieces(), { headers: { 'Content-Type': 'video/mp4', ETag: '"abc"' } });
  return new Response('Not found', { status: 404 });
} } };
const answers = [];
for (const { path = '/video/clip.mp4', method = 'GET', headers = {} } of JSON.parse(casesJson)) {
  read = 0;
  const response = await worker.fetch(new Request('https://chenyeni.com' + path, { method, headers }), env);
  const body = new Uint8Array(await response.arrayBuffer());
  answers.push({
    status: response.status,
    range: response.headers.get('Content-Range'),
    accept: response.headers.get('Accept-Ranges'),
    length: body.length,
    first: body.length ? body[0] : null,
    last: body.length ? body[body.length - 1] : null,
    bytes: [...body],
    read,
  });
}
console.log(JSON.stringify(answers));
'''


@unittest.skipUnless(shutil.which('node'), 'Node is needed to run the Worker')
class VideoRanges(unittest.TestCase):
    def answer(self, *cases):
        run = subprocess.run(['node', '--input-type=module', '-e', DRIVER, WORKER.as_uri(), json.dumps(cases)],
                             capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        return json.loads(run.stdout)

    def test_whole_file_without_range(self):
        [a] = self.answer({})
        self.assertEqual((a['status'], a['length'], a['accept']), (200, 1000, 'bytes'))
        self.assertEqual(a['bytes'], FILE)

    def test_parts_are_the_files_bytes(self):
        # The pieces the file arrives in begin at 0, 1, 2, 300, 400 and 750.
        for first, last in ((0, 0), (1, 300), (2, 299), (299, 300), (300, 749), (751, 998), (0, 999)):
            [a] = self.answer({'headers': {'Range': f'bytes={first}-{last}'}})
            self.assertEqual((a['status'], a['range']), (206, f'bytes {first}-{last}/1000'), (first, last))
            self.assertEqual(a['bytes'], FILE[first:last + 1], (first, last))

    def test_a_small_part_reads_little_of_the_file(self):
        # Safari's first question about a clip: the Worker must not wait for
        # the whole file before answering it.
        [a] = self.answer({'headers': {'Range': 'bytes=0-1'}})
        self.assertEqual(a['bytes'], [0, 1])
        self.assertLess(a['read'], 1000)

    def test_a_file_the_assets_give_no_length(self):
        whole, part = self.answer({'path': '/video/unsized.mp4'},
                                  {'path': '/video/unsized.mp4', 'headers': {'Range': 'bytes=998-'}})
        self.assertEqual((whole['status'], whole['bytes']), (200, FILE))
        self.assertEqual((part['status'], part['range'], part['bytes']), (206, 'bytes 998-999/1000', FILE[998:]))

    def test_first_two_bytes_as_safari_asks(self):
        [a] = self.answer({'headers': {'Range': 'bytes=0-1'}})
        self.assertEqual((a['status'], a['range'], a['length'], a['first'], a['last']),
                         (206, 'bytes 0-1/1000', 2, 0, 1))

    def test_from_a_byte_on_and_the_last_bytes(self):
        for header in ('bytes=990-', 'bytes=-10'):
            [a] = self.answer({'headers': {'Range': header}})
            self.assertEqual((a['status'], a['range'], a['length'], a['first']),
                             (206, 'bytes 990-999/1000', 10, 990 % 251), header)

    def test_end_past_the_file_is_cut_to_it(self):
        [a] = self.answer({'headers': {'Range': 'bytes=500-5000'}})
        self.assertEqual((a['status'], a['range'], a['length']), (206, 'bytes 500-999/1000', 500))

    def test_start_past_the_file(self):
        for header in ('bytes=1000-', 'bytes=-0'):
            [a] = self.answer({'headers': {'Range': header}})
            self.assertEqual((a['status'], a['range'], a['length']), (416, 'bytes */1000', 0), header)

    def test_ranges_a_server_may_ignore_get_the_whole_file(self):
        for header in ('bytes=5-2', 'bytes=0-1,5-6', 'items=0-1', 'bytes=-'):
            [a] = self.answer({'headers': {'Range': header}})
            self.assertEqual((a['status'], a['length']), (200, 1000), header)

    def test_if_range(self):
        same, changed = self.answer({'headers': {'Range': 'bytes=0-1', 'If-Range': '"abc"'}},
                                    {'headers': {'Range': 'bytes=0-1', 'If-Range': '"old"'}})
        self.assertEqual((same['status'], same['length']), (206, 2))
        self.assertEqual((changed['status'], changed['length']), (200, 1000))

    def test_file_already_held(self):
        [a] = self.answer({'headers': {'If-None-Match': 'W/"abc"'}})
        self.assertEqual((a['status'], a['length']), (304, 0))

    def test_head(self):
        [a] = self.answer({'method': 'HEAD'})
        self.assertEqual((a['status'], a['length'], a['accept']), (200, 0, 'bytes'))

    def test_missing_clip_gets_what_the_assets_answer(self):
        [a] = self.answer({'path': '/video/missing.mp4'})
        self.assertEqual(a['status'], 404)


if __name__ == '__main__':
    unittest.main()
