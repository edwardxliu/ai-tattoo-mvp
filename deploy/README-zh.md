# MUSEEN：在新云服务器首次部署后端

适用于**全新的 Ubuntu Server 24.04 LTS**，有 SSH 和 sudo 权限。使用系统 Python 3.12、独立 venv、systemd 和 Nginx；不需要 Docker、Node.js、GPU、旧服务器上的 Python 或 Vercel 密钥。如果机器是 Amazon Linux、Debian 或其他版本，先确认系统，再选择相应的安装命令。以下不是覆盖已有站点的升级脚本。

## 1. 先核对机器

在服务器执行：

```bash
cat /etc/os-release
uname -m
whoami
ps -p 1 -o comm=
sudo ss -ltnp
```

确认 PID 1 是 systemd、80/443/8000 没有被其他应用占用。如果已运行宝塔、Caddy、Apache 等，请不要关闭它们或另装 Nginx 抢占端口；应在已有代理上配置站点。云防火墙和主机防火墙应允许公网 TCP 80、443；SSH 只向管理 IP 放行，不要开放 8000。机器需要能通过 HTTPS 访问软件源和 OpenAI API。

准备一个指向新服务器公网 IPv4 的 API 域名。长期使用建议自己的子域名；临时也可尝试 `新公网IPv4.sslip.io`。只配置真正可用的 A/AAAA 记录。本文的 Nginx 初始配置监听 IPv4；使用 IPv6 时还需配置相应监听、防火墙和 DNS。

## 2. 上传、安装、测试

在**本机 PowerShell 的项目根目录**中运行（替换实际登录名、IP、密钥路径；密码登录时去掉 `-i` 和密钥路径）：

```powershell
$server = '登录名@新公网IP'
$key = 'C:\路径\新服务器密钥.pem'
scp -i $key .\deploy\museen-backend.tar.gz "${server}:~/"
ssh -i $key $server
```

以下命令在**新服务器同一个 Bash 会话**中分段执行；有报错先停，不要继续切流量。为避免覆盖其他部署，先确认 `/opt/museen/backend`、`/etc/museen` 和同名服务还不存在。

```bash
stage=$(mktemp -d)
tar -xzf ~/museen-backend.tar.gz -C "$stage" --no-same-owner
sudo apt-get update
sudo apt-get install -y python3 python3-venv ca-certificates curl nginx certbot python3-certbot-nginx
python3 -c 'import sys,ssl; print(sys.version); print(ssl.OPENSSL_VERSION)'
```

```bash
app=/opt/museen/backend
sudo useradd --system --user-group --no-create-home --home-dir /opt/museen --shell /usr/sbin/nologin museen
sudo install -d -m 0755 "$app"
sudo install -m 0644 "$stage/backend/main.py" "$stage/backend/requirements.txt" "$app/"
sudo install -d -o museen -g museen -m 0700 "$app/outputs"
sudo python3 -m venv "$app/.venv"
sudo "$app/.venv/bin/python" -m pip install -r "$app/requirements.txt"
"$app/.venv/bin/python" -m pip check
OPENAI_API_KEY=local-test-only "$app/.venv/bin/python" -B -m unittest discover -s "$stage/backend/tests"
```

这些测试使用模拟客户端，不调用付费接口。旧作品不包含在发布包中；要保留原图及修改历史，需要另行从旧服务器备份并迁移 `backend/outputs/` 中对应的 PNG 和 JSON，到新机后保证 `museen` 用户可读写。不要迁移旧虚拟环境。

## 3. 配密钥，先验证本机服务

```bash
sudo install -d -m 0750 /etc/museen
sudo test -e /etc/museen/backend.env || sudo install -m 0600 /dev/null /etc/museen/backend.env
sudoedit /etc/museen/backend.env
```

通过编辑器在服务器填写以下两项；不要加 `export`，也不要把真实密钥贴到聊天、Git 或 Vercel 的公共变量中：

```dotenv
OPENAI_API_KEY=替换为你的真实密钥
API_PUBLIC_BASE_URL=https://替换为新API域名
```

`API_PUBLIC_BASE_URL` 不带 `/api`。如旧服务使用了自定义模型，可在同一文件显式填写 `TEXT_MODEL`、`IMAGE_MODEL`、`IMAGE_QUALITY`。确保项目有相应模型的访问权限。此前如将真实密钥推送到 Git，先轮换，不要直接复用。

```bash
sudo install -m 0644 "$stage/deploy/tattoo-backend.service" /etc/systemd/system/tattoo-backend.service
sudo systemctl daemon-reload
sudo systemctl enable --now tattoo-backend
curl -fsS --retry 8 --retry-connrefused --retry-delay 1 http://127.0.0.1:8000/api/health
```

应返回 `{"status":"ok"}`。失败先看 `sudo journalctl -u tattoo-backend -n 60 --no-pager`，不要先改 Vercel。健康检查证明应用成功启动，不验证密钥有效性或生图权限。

## 4. 配 HTTPS

把下面的域名替换成第 3 步 URL 中的**主机名**（不含 https、路径或端口）。只在首次配置时安装站点文件；以后不要再次用模板覆盖 Certbot 加入的证书配置。

```bash
API_HOST='api.your-domain.example'
getent ahostsv4 "$API_HOST"
sed "s/API_HOST_HERE/$API_HOST/" "$stage/deploy/museen.nginx.conf.example" > "$stage/museen.conf"
sudo install -m 0644 "$stage/museen.conf" /etc/nginx/conf.d/museen.conf
sudo nginx -t && sudo systemctl enable --now nginx && sudo systemctl reload nginx
curl -fsS -H "Host: $API_HOST" http://127.0.0.1/api/health
sudo certbot --nginx --redirect -d "$API_HOST"
sudo certbot renew --dry-run
systemctl list-timers --all certbot.timer
```

确认域名解析到新机再申请；按 Certbot 提示自行确认邮箱等事项。HTTP-01 证书验证需要公网能访问 80 端口。不要使用旧域名证书或跳过 TLS 验证。若同一机器上的 HTTP 检查成功但公网失败，先检查域名、云安全组、主机防火墙与证书。

## 5. 从外网验收后再切 Vercel

从 Windows PowerShell：

```powershell
$api = 'https://替换为新API域名'
Invoke-RestMethod "$api/api/health"
(Invoke-RestMethod "$api/openapi.json").components.schemas.GenerateRequest.properties.include_mockup
```

两项均成功（第二项应显示布尔参数）后，在 Vercel 前端项目里先把 Preview 的 `NEXT_PUBLIC_API_BASE_URL` 设为 `$api` 的**实际 URL 值**，重新部署新版前端。用预览站走一遍「三问 → 确认 → 生图 → 图片显示 → 模拟付费」；此处单次真实生图会产生 API 用量。核对浏览器 Network 中请求和图片均指向新域名，没有证书或 CORS 错误。通过后再改 Production 并重新部署。若前端改用自定义域名，还要在 FastAPI 的 CORS 配置允许该前端来源。旧后端尚可用时，保留到切换验收完成。

这里的购买仍是模拟的，并无真正的付费鉴权。随包代理为 AI 接口设置了按来源 IP 的基础限速和并发限制，并阻止公网读取作品清单 JSON；这不等于用户鉴权或总费用上限。面向公众推广前，请增加相应控制并配置用量告警。

参考：[Ubuntu 的 Python venv 包](https://packages.ubuntu.com/noble/python/python3-venv)、[Nginx 的 Certbot 插件](https://packages.ubuntu.com/noble/python3-certbot-nginx)、[Let's Encrypt 域名验证](https://letsencrypt.org/docs/challenge-types/)、[Vercel 环境变量](https://vercel.com/docs/environment-variables/managing-environment-variables)。
