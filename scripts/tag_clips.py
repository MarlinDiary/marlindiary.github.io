"""Tags clips' colour as sRGB, without re-encoding them.

A clip made from sRGB pictures and left untagged is shown by Chrome as BT.709
video, about nine levels brighter than the picture it fades in over; Safari
shows it as sRGB either way. Each file gets BT.709 primaries, the sRGB
transfer, the BT.709 matrix and limited range, both in its own bitstream (a
bitstream filter, which copies the coded frames as they are) and in the MP4's
colr box, which browsers read first. The decoded frames are compared before
and after, and a file whose frames would change is left alone.

Usage: python3 scripts/tag_clips.py public/clips/*.mp4
check_site.py fails the build for a clip that is not tagged.
"""
import hashlib
import os
import subprocess
import sys
import tempfile
from pathlib import Path

BSF = {
    'h264': 'h264_metadata=colour_primaries=1:transfer_characteristics=13:matrix_coefficients=1',
    'hevc': 'hevc_metadata=colour_primaries=1:transfer_characteristics=13:matrix_coefficients=1',
    'av1': 'av1_metadata=color_primaries=1:transfer_characteristics=13:matrix_coefficients=1',
}


def run(*args):
    return subprocess.run(args, capture_output=True, text=True, check=True).stdout


def frames(path):
    """A digest of every decoded frame."""
    out = run('ffmpeg', '-nostdin', '-v', 'error', '-i', str(path), '-map', '0:v', '-f', 'framemd5', '-')
    return hashlib.sha256(''.join(l.rsplit(',', 1)[-1] for l in out.splitlines() if not l.startswith('#')).encode()).hexdigest()


def tag(path):
    codec = run('ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name',
                '-of', 'csv=p=0', str(path)).strip()
    before = frames(path)
    with tempfile.NamedTemporaryFile(suffix='.mp4', dir=path.parent, delete=False) as tmp:
        out = Path(tmp.name)
    try:
        run('ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', str(path), '-map', '0:v', '-c', 'copy',
            '-bsf:v', BSF[codec], '-movflags', '+faststart+write_colr',
            *(['-tag:v', 'hvc1'] if codec == 'hevc' else []), str(out))
        # ffmpeg writes the box from the container's description, which the
        # filter leaves unspecified: primaries, transfer, matrix, range.
        data = bytearray(out.read_bytes())
        at = data.find(b'colrnclx')
        if at < 0 or data.find(b'colrnclx', at + 1) >= 0:
            raise SystemExit(f'{path}: no single colr box written')
        data[at + 8:at + 15] = bytes([0, 1, 0, 13, 0, 1, 0])
        out.write_bytes(bytes(data))
        if frames(out) != before:
            raise SystemExit(f'{path}: its frames would change; left as it was')
        os.replace(out, path)
    finally:
        out.unlink(missing_ok=True)
    print(f'{path}: {codec}, tagged sRGB')


if __name__ == '__main__':
    for name in sys.argv[1:]:
        tag(Path(name))
