#!/bin/sh
set -eu
ROOT=/opt/bizhi-remote
cd "$ROOT"
test -s id_ed25519.pub
test -s remote.htpasswd
test -s remote-console.nginx.conf
grep -Eq '^Include[[:space:]]+/etc/ssh/sshd_config.d/\*\.conf' /etc/ssh/sshd_config
if ! id bizhitunnel >/dev/null 2>&1; then useradd --create-home --shell /bin/sh bizhitunnel; fi
install -d -m 700 -o bizhitunnel -g bizhitunnel /home/bizhitunnel/.ssh
{ printf 'restrict,port-forwarding,permitlisten="127.0.0.1:17789",permitlisten="127.0.0.1:15100",command="/bin/false" '; cat id_ed25519.pub; } > /home/bizhitunnel/.ssh/authorized_keys
chown bizhitunnel:bizhitunnel /home/bizhitunnel/.ssh/authorized_keys
chmod 600 /home/bizhitunnel/.ssh/authorized_keys
cat > /etc/ssh/sshd_config.d/70-bizhi-remote.conf <<'EOF'
Match User bizhitunnel
    AuthenticationMethods publickey
    PasswordAuthentication no
    KbdInteractiveAuthentication no
    AllowTcpForwarding remote
    AllowStreamLocalForwarding no
    PermitListen 127.0.0.1:17789 127.0.0.1:15100
    GatewayPorts no
    PermitTTY no
    X11Forwarding no
    AllowAgentForwarding no
    MaxSessions 0
    ClientAliveInterval 15
    ClientAliveCountMax 3
Match all
EOF
sshd -t
sshd -T -C user=bizhitunnel,host=localhost,addr=127.0.0.1 | grep -E '^(allowtcpforwarding|permitlisten|maxsessions|gatewayports) '
systemctl reload sshd
chmod 644 remote.htpasswd remote-console.nginx.conf
IMAGE=$(docker inspect qingsu-tls --format '{{.Image}}')
docker run --rm --network host --read-only --tmpfs /tmp --cap-drop ALL --cap-add SETUID --cap-add SETGID --cap-add CHOWN --security-opt no-new-privileges --entrypoint nginx \
  -v "$ROOT/remote-console.nginx.conf:/etc/nginx/remote.conf:ro" \
  -v "$ROOT/remote.htpasswd:/etc/nginx/remote.htpasswd:ro" \
  -v /etc/letsencrypt:/etc/letsencrypt:ro "$IMAGE" -t -c /etc/nginx/remote.conf
if docker inspect bizhi-remote >/dev/null 2>&1; then
    echo 'bizhi-remote already exists; refusing to replace a running entry automatically.' >&2
    exit 1
fi
docker run -d --name bizhi-remote --restart unless-stopped --network host --read-only --tmpfs /tmp:rw,noexec,nosuid,size=16m \
  --cap-drop ALL --cap-add SETUID --cap-add SETGID --cap-add CHOWN --security-opt no-new-privileges --memory 64m --cpus 0.15 --pids-limit 64 \
  --log-opt max-size=1m --log-opt max-file=2 --entrypoint nginx \
  -v "$ROOT/remote-console.nginx.conf:/etc/nginx/remote.conf:ro" \
  -v "$ROOT/remote.htpasswd:/etc/nginx/remote.htpasswd:ro" \
  -v /etc/letsencrypt:/etc/letsencrypt:ro "$IMAGE" -c /etc/nginx/remote.conf -g 'daemon off;'
cat > /etc/letsencrypt/renewal-hooks/deploy/bizhi-remote-reload <<'EOF'
#!/bin/sh
set -eu
docker exec bizhi-remote nginx -t -c /etc/nginx/remote.conf
docker exec bizhi-remote nginx -c /etc/nginx/remote.conf -s reload
EOF
chmod 700 /etc/letsencrypt/renewal-hooks/deploy/bizhi-remote-reload
echo 'Remote HTTPS gateway installed.'
