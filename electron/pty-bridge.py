# electron/pty-bridge.py
"""Local macOS/POSIX terminal. stdin receives JSON lines, stdout is raw PTY output."""
import errno
import fcntl
import json
import os
import pty
import select
import signal
import struct
import sys
import termios
import time

def resize(fd, cols, rows):
    cols = max(2, min(500, int(cols)))
    rows = max(2, min(300, int(rows)))
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))

def write_all(fd, data):
    while data:
        count = os.write(fd, data)
        data = data[count:]

def main():
    shell = sys.argv[1]
    cols, rows = int(sys.argv[2]), int(sys.argv[3])
    pid, fd = pty.fork()
    if pid == 0:
        os.execv(shell, [shell, "-l", "-i"])
    def stop(_signal, _frame):
        raise SystemExit(0)
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGHUP, stop)
    pending = b""
    try:
        resize(fd, cols, rows)
        while True:
            readable, _, _ = select.select([fd, 0], [], [])
            if fd in readable:
                try:
                    output = os.read(fd, 65536)
                except OSError as exc:
                    if exc.errno == errno.EIO:
                        break
                    raise
                if not output:
                    break
                write_all(1, output)
            if 0 in readable:
                data = os.read(0, 65536)
                if not data:
                    break
                pending += data
                if len(pending) > 2 * 1024 * 1024:
                    raise ValueError("Terminal input exceeds limit")
                while b"\n" in pending:
                    line, pending = pending.split(b"\n", 1)
                    message = json.loads(line.decode("utf-8"))
                    if message["kind"] == "input":
                        write_all(fd, message["data"].encode("utf-8"))
                    elif message["kind"] == "resize":
                        resize(fd, message["cols"], message["rows"])
    except (BrokenPipeError, SystemExit):
        pass
    finally:
        try:
            os.close(fd)
        except OSError:
            pass
        try:
            os.killpg(pid, signal.SIGHUP)
        except OSError:
            pass
        for _ in range(20):
            try:
                if os.waitpid(pid, os.WNOHANG)[0]:
                    return
            except ChildProcessError:
                return
            time.sleep(0.05)
        try:
            os.killpg(pid, signal.SIGKILL)
        except OSError:
            pass
        try:
            os.waitpid(pid, 0)
        except ChildProcessError:
            pass

if __name__ == "__main__":
    main()
