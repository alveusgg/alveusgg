#!/bin/bash

set_env() {
  key=$1 value=$2 file=${3:-.env}
  [ -f "$file" ] || : > "$file"
  tmp=$(mktemp) || return 1
  if grep -q "${key}=" "$file";>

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

cp ./apps/website/.env.example ./apps/website/.env

Trcp_Api_Key="$(openssl rand -base64 32)"

set_env NEXTAUTH_SECRET "$(openssl rand -base64 32)" ./apps/website/.env;
set_env ACTION_API_SECRET "$(openssl rand -base64 32)" ./apps/website/.env;
set_env TRCP_API_SHARED_KEY $Trcp_Api_Key ./apps/website/.env;
set_env CRON_SECRET "$(openssl rand -base64 32)" ./apps/website/.env;
set_env DATA_ENCRYPTION_PASSPHRASE "k1:$(openssl rand -base64 24)" ./apps/website/.env;
set_env DATA_ENCRYPTION_KEY "k1:$(openssl rand -base64 32)" ./apps/website/.env;
set_env DATA_BLIND_INDEX_KEY "$(openssl rand -base64 32)" ./apps/website/.env;

set_env DATA_ENCRYPTION_PASSPHRASE "$(openssl rand -base64 32)" ./apps/website/.env;

cp apps/database/.env.example apps/database/.env

cp apps/donations/worker/.env.example apps/donations/worker/.env

set_env SHARED_KEY $Trcp_Api_Key apps/donations/worker/.env;

