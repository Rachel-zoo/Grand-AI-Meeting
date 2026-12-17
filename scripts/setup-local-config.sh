#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -e backend/config/config.yaml ]; then
  echo "Using existing backend/config/config.yaml"
  exit 0
fi
umask 077
jwt_secret=$(openssl rand -hex 32)
cat > backend/config/config.yaml <<YAML
server:
  port: "8080"
database:
  host: mysql
  port: "3306"
  username: root
  password: local-ai-meeting
  dbname: ai_meeting
redis:
  host: redis
  port: 6379
  password: ""
  db: 0
jwt:
  secret: "$jwt_secret"
  expire: 7200
ai:
  provider: deepseek
  deepseek:
    enabled: true
    endpoint: https://api.deepseek.com/chat/completions
    model: deepseek-chat
    api_key: ""
YAML
echo "Created backend/config/config.yaml"
