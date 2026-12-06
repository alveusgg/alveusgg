#!/bin/bash
set -e

set_env() {
  key=$1 value=$2 file=${3:-.env}
  [ -f "$file" ] || : > "$file"
  if grep -q "^${key}=" "$file"; then
    KEY="$key" VALUE="$value" perl -i -ne '
      if (/^$ENV{KEY}=/) {
        print "$ENV{KEY}=$ENV{VALUE}\n" unless $done++;
        next;
      }
      print;
    ' "$file"
  else
    if [ -s "$file" ] && [ -n "$(tail -c1 "$file")" ]; then
      echo >> "$file"
    fi
    printf '%s=%s\n' "$key" "$value" >> "$file"
  fi
}

DONATIONS_SHARED_KEY="$(openssl rand -base64 32)"
CHATBOT_SHARED_KEY="$(openssl rand -base64 32)"

cp apps/website/.env.example apps/website/.env
set_env NEXTAUTH_SECRET "$(openssl rand -base64 32)" apps/website/.env
set_env CRON_SECRET "$(openssl rand -base64 32)" apps/website/.env
set_env TRPC_API_SHARED_KEY "donations:$DONATIONS_SHARED_KEY,chatbot:$CHATBOT_SHARED_KEY" apps/website/.env
set_env DONATIONS_MANAGER_API_KEY_LABEL donations apps/website/.env
set_env DATA_ENCRYPTION_PASSPHRASE "$(openssl rand -base64 24)" apps/website/.env
set_env DATA_ENCRYPTION_KEYS "k1:$(openssl rand -base64 32)" apps/website/.env
set_env DATA_BLIND_INDEX_KEY "$(openssl rand -base64 32)" apps/website/.env

cp apps/database/.env.example apps/database/.env

cp apps/donations/worker/.env.example apps/donations/worker/.env
set_env SHARED_KEY "$DONATIONS_SHARED_KEY" apps/donations/worker/.env

cp apps/chatbot/.env.example apps/chatbot/.env
set_env SHARED_KEY "$CHATBOT_SHARED_KEY" apps/chatbot/.env
