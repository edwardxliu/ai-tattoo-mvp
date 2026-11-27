#!/usr/bin/env bash
# Configure a fresh AL2 HTTPS proxy. Does not edit the backend environment or security groups.
set -euo pipefail
die() { printf 'Stopped: %s\n' "$*" >&2; exit 1; }
[[ $# -ge 1 && $# -le 2 && $EUID != 0 ]] || die "Run as ec2-user: bash $0 /path/to/museen-check [public-IPv4]"
. /etc/os-release
[[ $ID == amzn && $VERSION_ID == 2 && $(uname -m) == x86_64 ]] || die "Expected AL2 x86_64."
template=$(realpath "$1/deploy/museen.nginx.conf.example")
[[ -r $template && -x /opt/museen/uv ]] || die "Missing release template or installed uv."
cd /
sudo -n id -u >/dev/null
curl --noproxy '*' -fsS http://127.0.0.1:8000/api/health >/dev/null || die "Check tattoo-backend before configuring HTTPS."

ip=${2:-}
if [[ -z $ip ]]; then
    metadata=http://169.254.169.254/latest
    token=$(curl --noproxy '*' -fsS --max-time 4 -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' "$metadata/api/token") || die "IMDS unavailable. Pass the instance's public IPv4 as the second argument."
    ip=$(curl --noproxy '*' -fsS --max-time 4 -H "X-aws-ec2-metadata-token: $token" "$metadata/meta-data/public-ipv4") || die "Check Public IPv4 address in the EC2 console."
    unset token
fi
python3 -c 'import ipaddress,sys; a=ipaddress.IPv4Address(sys.argv[1]); sys.exit(not (a.is_global and not a.is_multicast and str(a)==sys.argv[1]))' "$ip" || die "Expected a public IPv4 address."
host="$ip.sslip.io"
getent ahostsv4 "$host" | awk -v ip="$ip" '$1==ip {ok=1} END {exit !ok}' || die "DNS does not resolve $host to $ip."
echo "API hostname: $host"

if ! systemctl is-active --quiet nginx && ss -ltn | grep -Eq ':(80|443)[[:space:]]'; then
    die "Another process owns a web port. No process was stopped."
fi
if ! rpm -q nginx >/dev/null; then
    sudo -n amazon-linux-extras install nginx1 -y
fi

tls=/opt/museen-tls
cb="$tls/venv/bin/certbot"
root=/var/www/museen-acme
conf=/etc/nginx/conf.d/museen.conf
tmp=$(mktemp -d)
trap 'rm -f -- "$tmp/http" "$tmp/tls" "$tmp/service" "$tmp/timer"; rmdir -- "$tmp"' EXIT
cat > "$tmp/http" <<EOF
server {
    listen 80;
    server_name $host;
    location ^~ /.well-known/acme-challenge/ { root $root; try_files \$uri =404; }
    location = /api/health { proxy_pass http://127.0.0.1:8000; }
    location / { return 404; }
}
EOF
# Serve only challenge files and health over HTTP. Keep the packaged rate limits
# and PNG-only output routes on the HTTPS listener.
awk -v name="$host" '
    {gsub(/API_HOST_HERE/,name)}
    /^    listen 80;$/ {
        print "    listen 443 ssl;"
        print "    ssl_certificate /etc/letsencrypt/live/" name "/fullchain.pem;"
        print "    ssl_certificate_key /etc/letsencrypt/live/" name "/privkey.pem;"
        print "    ssl_protocols TLSv1.2 TLSv1.3;"
        n++; next
    }
    {print}
    END {if(n!=1) exit 1}
' "$template" | cat "$tmp/http" - > "$tmp/tls"

if sudo -n test -e "$conf"; then
    sudo -n cmp -s "$tmp/http" "$conf" || sudo -n cmp -s "$tmp/tls" "$conf" || die "Existing $conf differs. Not overwriting it."
else
    sudo -n install -m 0644 "$tmp/http" "$conf"
fi
sudo -n install -d -m 0755 "$root/.well-known/acme-challenge"
sudo -n /usr/sbin/nginx -t
sudo -n systemctl start nginx
sudo -n systemctl reload nginx
sudo -n systemctl enable nginx
curl --noproxy '*' -fsS -H "Host: $host" http://127.0.0.1/api/health >/dev/null

# Certbot runs as root, so its interpreter must not live in the app user's writable home.
sudo -n install -d -m 0755 "$tls"
if ! sudo -n test -x "$tls/venv/bin/python"; then
    sudo -n -H env UV_PYTHON_INSTALL_DIR="$tls/pythons" UV_NO_CACHE=1 /opt/museen/uv venv --no-config --managed-python --python 3.12 "$tls/venv"
fi
if ! sudo -n test -x "$cb"; then
    sudo -n -H /opt/museen/uv pip install --no-config --no-cache --only-binary=:all: --python "$tls/venv/bin/python" certbot
fi
sudo -n "$cb" certonly --webroot -w "$root" --cert-name "$host" -d "$host" --keep-until-expiring
if ! sudo -n cmp -s "$tmp/tls" "$conf"; then
    sudo -n install -m 0644 "$tmp/tls" "$conf"
    if ! sudo -n /usr/sbin/nginx -t || ! sudo -n systemctl reload nginx; then
        sudo -n install -m 0644 "$tmp/http" "$conf"
        sudo -n /usr/sbin/nginx -t && sudo -n systemctl reload nginx
        die "TLS configuration failed; restored the HTTP health/challenge configuration."
    fi
fi
curl --noproxy '*' --retry 4 --retry-connrefused --retry-delay 1 -fsS --resolve "$host:443:127.0.0.1" "https://$host/api/health"
printf '\n'

cat > "$tmp/service" <<EOF
[Unit]
Description=Renew MUSEEN API certificate
[Service]
Type=oneshot
ExecStart=$cb renew --quiet --cert-name $host --deploy-hook "/usr/bin/systemctl reload nginx"
EOF
cat > "$tmp/timer" <<'EOF'
[Unit]
Description=Check MUSEEN TLS renewal twice daily
[Timer]
OnCalendar=*-*-* 03,15:23:00
Persistent=true
[Install]
WantedBy=timers.target
EOF
for kind in service timer; do
    unit=/etc/systemd/system/museen-cert-renew.$kind
    if sudo -n test -e "$unit"; then
        sudo -n cmp -s "$tmp/$kind" "$unit" || die "Refusing to overwrite $unit"
    else
        sudo -n install -m 0644 "$tmp/$kind" "$unit"
    fi
done
sudo -n systemctl daemon-reload
sudo -n systemctl enable museen-cert-renew.timer
sudo -n systemctl start museen-cert-renew.timer
printf 'Local TLS health OK. Test from Windows: curl.exe -fsS https://%s/api/health\n' "$host"
