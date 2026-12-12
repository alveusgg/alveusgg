FROM node:24-alpine
ENV CI="true"

## Install pnpm
COPY --from=ghcr.io/pnpm/pnpm:12-alpine /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done

## Copy root files
WORKDIR /app
COPY ./.npmrc .
COPY ./package.json .
COPY ./pnpm-lock.yaml .
COPY ./pnpm-workspace.yaml .

## Copy database files
WORKDIR /app/apps/database
COPY ./apps/database/tsconfig.json .
COPY ./apps/database/package.json .
COPY ./apps/database/tsdown.config.ts .
COPY ./apps/database/prisma.config.ts .
COPY ./apps/database/src/ src/

## Resolve the website's type-only workspace dependency without installing it
COPY ./apps/website/package.json /app/apps/website/package.json

## Copy chatbot files
WORKDIR /app/apps/chatbot
COPY ./apps/chatbot/tsconfig.json .
COPY ./apps/chatbot/package.json .
COPY ./apps/chatbot/.env .

## Install dependencies
RUN --mount=type=secret,id=github_token,target=/tmp/github_token \
		--mount=type=cache,id=pnpm,target=/pnpm/store \
    set -eu; \
		printf "//npm.pkg.github.com/:_authToken=%s\\n" "$(cat /tmp/github_token)" > "$HOME/.npmrc"; \
    pnpm ci --filter-prod "{.}..."; \
    rm -f "$HOME/.npmrc"

## Copy code
COPY ./apps/chatbot/src/ src/

CMD ["pnpm", "start"]
