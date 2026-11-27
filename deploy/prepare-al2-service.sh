#!/usr/bin/env bash
# Prepare a loopback-only service from a known-working AL2 validation directory.
set -euo pipefail
umask 077
die() { printf 'Stopped: %s\n' "$*" >&2; exit 1; }
[[ $# == 1 ]] || die "Usage: bash $0 /path/to/museen-check.XXXXXX"
[[ $EUID != 0 ]] || die "Run as the SSH user, not with sudo."
. /etc/os-release
[[ $ID == amzn && $VERSION_ID == 2 && $(uname -m) == x86_64 ]] || die "Expected Amazon Linux 2 x86_64."
src=$(cd -- "$1" && pwd -P)
uv="$src/tools/uv"
tested="$src/backend/.venv/bin/python"
[[ -x $uv && -x $tested && -f $src/deploy/tattoo-backend.service ]] || die "Not a completed MUSEEN validation directory."
if ss -ltn | grep -Eq ':8000[[:space:]]'; then
    die "Port 8000 is in use. Stop only the foreground validation server, then retry."
fi

app=/opt/museen/backend
home=/var/lib/museen
unit=/etc/systemd/system/tattoo-backend.service
envfile=/etc/museen/backend.env
py="$home/venv/bin/python"
version=$("$tested" -c 'import platform; print(platform.python_version())')
tmp=$(mktemp -d)
trap 'rm -f -- "$tmp/frozen.txt" "$tmp/unit" "$tmp/env"; rmdir -- "$tmp"' EXIT
"$uv" pip freeze --python "$tested" > "$tmp/frozen.txt"
grep -q '^openai==' "$tmp/frozen.txt" || die "No OpenAI SDK in the tested environment."

# Keep the packaged service's loopback binding and use hardening understood by AL2.
sed -e "s|/opt/museen/backend/.venv/bin/python|$py|" \
    -e 's/^ProtectSystem=strict$/ProtectSystem=full/' \
    -e 's|^ReadWritePaths=.*|ReadOnlyDirectories=/var/lib/museen|' \
    "$src/deploy/tattoo-backend.service" > "$tmp/unit"
# Mixed PASSWD/NOPASSWD rules can prompt for sudo -v even when commands run passwordlessly.
sudo -n id -u >/dev/null
put() {
    if sudo test -e "$2"; then
        sudo cmp -s "$1" "$2" || die "Existing file differs; not overwriting $2"
    else
        sudo install -o root -g root -m "$3" -- "$1" "$2"
    fi
}
if sudo test -e "$unit"; then
    sudo cmp -s "$tmp/unit" "$unit" || die "A different tattoo-backend.service already exists."
elif [[ $(systemctl show -p LoadState tattoo-backend.service 2>/dev/null || :) == LoadState=loaded ]]; then
    die "A tattoo-backend unit is already installed elsewhere."
fi
if id museen >/dev/null 2>&1; then
    [[ $(getent passwd museen | cut -d: -f6,7) == "$home:/sbin/nologin" && $(id -gn museen) == museen ]] || die "Existing museen account does not match this service."
else
    sudo useradd --system --user-group --no-create-home --home-dir "$home" --shell /sbin/nologin museen
fi
sudo install -d -m 0755 /opt/museen "$app" "$app/tests"
sudo install -d -m 0700 -o museen -g museen "$home" "$app/outputs"
put "$uv" /opt/museen/uv 0755
put "$src/backend/main.py" "$app/main.py" 0644
put "$src/backend/requirements.txt" "$app/requirements.txt" 0644
put "$src/backend/tests/test_generation_flow.py" "$app/tests/test_generation_flow.py" 0644
put "$tmp/frozen.txt" "$app/requirements.al2.txt" 0644

# A venv is not movable. Recreate it outside the login home with the tested pins.
cd "$app"
as_service() {
    sudo -u museen -H env UV_PYTHON_INSTALL_DIR="$home/pythons" UV_NO_CACHE=1 UV_CONCURRENT_DOWNLOADS=2 "$@"
}
if ! as_service test -x "$py"; then
    as_service /opt/museen/uv venv --managed-python --python "$version" "$home/venv"
fi
as_service "$py" -c 'import os, platform, ssl, sys; assert platform.python_version() == sys.argv[1] and os.path.realpath(sys.base_prefix).startswith("/var/lib/museen/pythons/"); print(platform.python_version(), ssl.OPENSSL_VERSION)' "$version"
as_service /opt/museen/uv pip install --python "$py" --only-binary=:all: -r requirements.al2.txt
as_service /opt/museen/uv pip check --python "$py"
as_service env OPENAI_API_KEY=offline-test "$py" -B -m unittest discover -s tests

shopt -s nullglob
for file in "$src"/backend/outputs/*; do
    name=${file##*/}
    [[ -f $file && ! -L $file ]] || continue
    [[ $name =~ ^(flash_|mockup_)[0-9a-f]{32}\.png$ || $name =~ ^[0-9a-f]{32}\.json$ ]] || continue
    if ! sudo test -e "$app/outputs/$name"; then
        sudo install -m 0600 -o museen -g museen -- "$file" "$app/outputs/$name"
    fi
done
sudo install -d -m 0750 /etc/museen
if ! sudo test -e "$envfile"; then
    printf '%s\n' 'OPENAI_API_KEY=' 'API_PUBLIC_BASE_URL=http://127.0.0.1:8000' > "$tmp/env"
    put "$tmp/env" "$envfile" 0600
fi
put "$tmp/unit" "$unit" 0644
sudo systemctl daemon-reload
printf 'Prepared. Set the API key with sudoedit %s before starting tattoo-backend.\n' "$envfile"
