"""Release signing. Uses an existing OS certificate or GPG agent. No keys in the build tree."""
import argparse
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import urlsplit


def windows_options(tool, thumbprint, timestamp):
    if not any((tool, thumbprint, timestamp)):
        return None
    if not tool or not tool.is_absolute() or not tool.is_file() or tool.name.lower() != "signtool.exe":
        raise ValueError("Supply the absolute path to the Windows SDK signtool.exe.")
    if not re.fullmatch(r"[A-Fa-f0-9]{40}", thumbprint or ""):
        raise ValueError("Pass the 40-character certificate thumbprint from CurrentUser/My.")
    uri = urlsplit(timestamp or "")
    if (uri.scheme != "https" or not uri.hostname or uri.username is not None or
            uri.password is not None or uri.query or uri.fragment):
        raise ValueError("Pass the HTTPS RFC 3161 timestamp URL supplied by the certificate provider.")
    return tool, thumbprint, timestamp


def sign_windows(options, executable):
    if not options:
        return
    if executable.suffix.lower() != ".exe" or executable.is_symlink() or not executable.is_file():
        raise ValueError("Expected a regular EXE in the packaging stage.")
    tool, thumbprint, timestamp = options
    # /sha1 identifies an existing certificate, not the file or timestamp digest.
    subprocess.run([tool, "sign", "/s", "My", "/sha1", thumbprint, "/fd", "SHA256",
                    "/tr", timestamp, "/td", "SHA256", executable], check=True)
    subprocess.run([tool, "verify", "/pa", "/all", "/tw", executable], check=True)


def sign_checksums(tool, fingerprint, folder):
    from empacotar import ler_somas, conferir_soma
    if not tool.is_absolute() or not tool.is_file():
        raise ValueError("Pass the absolute path to the GPG executable.")
    if not re.fullmatch(r"(?:[A-Fa-f0-9]{40}|[A-Fa-f0-9]{64})", fingerprint):
        raise ValueError("A full signing fingerprint is required.")
    sums = folder/"SHA256SUMS.txt"
    signature = folder/"SHA256SUMS.txt.asc"
    packages = ler_somas(folder)
    if not packages or signature.exists() or signature.is_symlink():
        raise ValueError("Finish packaging in a new folder before signing.")
    for name in packages:
        conferir_soma(folder/name)
    # Never overwrite an existing detached signature. gpg-agent handles any prompt.
    subprocess.run([tool, "--batch", "--armor", "--detach-sign", "--local-user", fingerprint,
                    "--output", signature, sums], check=True)
    result = subprocess.run([tool, "--batch", "--status-fd", "1", "--verify", signature, sums],
                            check=True, capture_output=True)
    valid = [line.split() for line in result.stdout.decode("utf8", errors="replace").splitlines()
             if line.startswith("[GNUPG:] VALIDSIG ")]
    if len(valid) != 1 or fingerprint.upper() not in (valid[0][2], valid[0][-1]):
        raise ValueError("The signing fingerprint does not match. Do not distribute this set.")
    print("Signature verified:", signature.name)


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--gpg", type=Path, required=True)
    cli.add_argument("--fingerprint", required=True)
    cli.add_argument("--folder", type=Path, required=True)
    args = cli.parse_args()
    sign_checksums(args.gpg, args.fingerprint, args.folder.resolve())
