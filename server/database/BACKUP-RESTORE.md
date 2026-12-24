# Dream Voyager — Backups & Restore (checklist 10)

Script: `server/scripts/backup.sh` — MySQL dump (`mysqldump
--single-transaction`, gzipped) + tarball of the docroot and API dir
(excluding `node_modules`/`.git`), UTC timestamp in every filename,
SHA-256 checksums file, automatic pruning after 14 days
(`RETENTION_DAYS`). Credentials are read from the environment only;
the DB password is passed via `MYSQL_PWD`, never on the command line.

**Status: not scheduled and not run against live by the change that
added it.** Scheduling needs the owner's go-ahead (below).

## Schedule on cPanel (owner step)

1. Upload `backup.sh` to the server (e.g. `~/scripts/backup.sh`),
   `chmod 700`.
2. cPanel → Cron Jobs → add a daily job (e.g. 03:15 server time).
   The cron environment has no app env vars, so set them inline in a
   wrapper or a `chmod 600` env file the script sources — do not put
   the DB password in the cron line itself if the account is shared.
   Example cron line (paths are examples — confirm the real docroot
   and API dir first):

   ```
   15 3 * * * DB_HOST=localhost DB_USER=<cpaneluser>_dreamvoyager DB_NAME=<cpaneluser>_dreamvoyager BACKUP_DIR=$HOME/backups/dreamvoyager DOCROOT=$HOME/public_html API_DIR=$HOME/<api-dir> /bin/bash $HOME/scripts/backup.sh >> $HOME/backups/dreamvoyager/backup.log 2>&1
   ```

   Simpler and safer: create `~/.dv-backup-env` (`chmod 600`) with
   `export DB_PASSWORD=...` etc., and make the cron command
   `source ~/.dv-backup-env && /bin/bash ~/scripts/backup.sh`.

3. Verify the first run produces `db-*.sql.gz`, `files-*.tar.gz` and
   `checksums-*.sha256` in `~/backups/dreamvoyager`, and check the log.

## Off-server copy (important)

Backups that live only on the same cPanel account do not survive
account/host loss. Copy them off-server regularly — e.g. download the
weekly set, or sync to object storage / another machine. Until an
off-server copy exists, treat backups as protection against bad
deploys and accidental deletes only, not against host failure.

## Restore

Database (into an empty database — this overwrites same-named tables):

```bash
cd ~/backups/dreamvoyager
sha256sum -c checksums-<STAMP>.sha256        # verify integrity first
gunzip -c db-<STAMP>.sql.gz | mysql -h localhost -u <DB_USER> -p <DB_NAME>
```

Files:

```bash
tar -tzf files-<STAMP>.tar.gz | head         # inspect paths first
tar -xzf files-<STAMP>.tar.gz -C /           # tar strips the leading /; extracting at / restores original locations
# then: cd <api-dir> && npm ci --omit=dev   # node_modules is excluded from the tarball
# restart the Node app in cPanel (Setup Node.js App → Restart)
```

After any restore: check `https://dreamvoyagerg.com`, log in as admin,
and confirm bookings/packages counts look right before announcing.
Test a restore into a scratch database at least once — an untested
backup is a hope, not a backup.
