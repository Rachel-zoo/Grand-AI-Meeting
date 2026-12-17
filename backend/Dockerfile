# ============================================================
# AI-Meeting Dockerfile
# 多阶段构建: 编译 → 运行, 最终镜像约 30MB
# ============================================================

# 阶段1: 编译
FROM golang:1.24.1-alpine AS builder

WORKDIR /build

# 先拷依赖文件, 利用 Docker 缓存
COPY go.mod go.sum ./
RUN go mod download

# 拷源码
COPY . .

# 编译 (CGO 禁用, 静态链接)
RUN CGO_ENABLED=0 GOOS=linux go build -o ai-meeting .

# 阶段2: 运行
FROM alpine:latest

WORKDIR /app

# 使用 Go 基础镜像的 CA 证书访问 HTTPS 模型接口
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=builder /usr/local/go/lib/time/zoneinfo.zip /app/zoneinfo.zip
ENV TZ=Asia/Shanghai ZONEINFO=/app/zoneinfo.zip
# 拷二进制和静态资源
COPY --from=builder /build/ai-meeting .
COPY --from=builder /build/static ./static

# 配置文件通过 volume 挂载, 不打进镜像
# docker run -v $(pwd)/config:/app/config ...

EXPOSE 8080

ENTRYPOINT ["./ai-meeting"]
