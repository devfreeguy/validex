# Validex testnet deployment

`testnet.validex.space` runs the `staging` branch on Algorand testnet
and Concordium testnet, beside production on the same VM. Nothing here is
shared with production except the Postgres and Redis containers and the
`alpha` network.

| | Production | Testnet |
|---|---|---|
| Folder | `/opt/apps/validex` | `/opt/apps/validex-testnet` |
| Container | `validex-api`, `127.0.0.1:3003` | `validex-testnet-api`, `127.0.0.1:3008` |
| Images | `validex-api`, `validex-migrator` (`<sha>`, `latest`) | `validex-testnet-api`, `validex-testnet-migrator` (`testnet-<sha>`, `testnet`) |
| Database | `validex_db` / `validex_user` | `validex_testnet_db` / `validex_testnet_user` |
| Redis prefix | `validex:` | `validex-testnet` |
| Systemd | `validex.service` | `validex-testnet.service` |
| Workflow | `deploy.yml` (push to `main`) | `deploy-testnet.yml` (push to `staging`) |

## Server setup (once)

1. As the SSH user, create `/opt/apps/validex-testnet/` with `secrets/`
   (mode 700), `.env` (from `env.example`, mode 600) and
   `secrets/anchor.export` (the Concordium anchor account key file, mode 600).
   The database and user are created on the shared Postgres.
2. Run `sudo bash /opt/apps/validex-testnet/server-setup.sh`. It makes
   `deploy` the folder owner, writes the Redis password into `.env`, installs
   and enables `validex-testnet.service`, and adds the Caddy block for
   `testnet.validex.space` (validated before reload, restored on failure).
3. Push to `staging`. `deploy.sh` pulls both images, runs the
   migrations, recreates the container and records `image.env` only after the
   health check reports `"network":"testnet"`.

`deploy.sh` refuses to pull when `/` has less than 5 GB free, because the VM's
disk is shared with production.

After a healthy deploy it also removes older testnet image tags, so they do not
pile up. Production's images are never listed or removed.

## Concordium payments

`validex-testnet-facilitator` (from `apps/facilitator`) listens on port 3009 on a
network of its own that only the testnet API also joins. No port is published.

It needs `secrets/sponsor.export`, the sponsor account's key file, owned by
`deploy` (uid 1002) with mode 600 and mounted read only. The payTo account only
receives, so the server needs its address (in `compose.yml`) and not its key.

A rollback to an image from before the facilitator existed also needs the
previous `compose.yml`.

## Rollback

Same as production: edit `IMAGE_TAG` in `image.env` to an earlier
`testnet-<sha>` and run `GHCR_USER=... GHCR_TOKEN=... ./deploy.sh`, which pulls
it again from GHCR.
