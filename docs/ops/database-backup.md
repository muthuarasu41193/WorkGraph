# Database backup

The live database is on the Supabase free plan, which keeps no backups.
`scripts/backup-database.ps1` exports it to your own computer. Run it weekly, and
before running any SQL by hand.

The files hold personal data and paid guide text. The repository is public, so
they must never be committed or uploaded as a GitHub artifact. The script refuses
to write inside a Git folder.

## One-time setup

Install the PostgreSQL client tools, at the same major version as the database or
newer (Supabase shows the version under Project Settings, Infrastructure):

```powershell
winget install PostgreSQL.PostgreSQL.17
```

Add the `bin` folder (for example `C:\Program Files\PostgreSQL\17\bin`) to PATH
and open a new terminal.

In the Supabase dashboard, press **Connect** and copy the **Session pooler**
connection string. Put your database password in place of the placeholder,
percent-encoding characters such as `@ : / #`.

## Back up

```powershell
.\scripts\backup-database.ps1
```

Paste the connection string when asked; it is not shown or saved. Files go to
`%USERPROFILE%\WorkGraph-backups`. Use `-OutputDir` for another folder.

## Try a restore

Do this once, so you know the file is good. Restore into an empty local database,
never into the live one:

```powershell
createdb -U postgres workgraph_restore
```

```powershell
pg_restore -U postgres --no-owner --dbname=workgraph_restore "$env:USERPROFILE\WorkGraph-backups\<file>-public.dump"
```

A plain Postgres has no Supabase roles or `auth` schema, so errors about those are
expected. Check that the row counts of your main tables look right, then delete
the test database:

```powershell
dropdb -U postgres workgraph_restore
```

Storage files (uploaded resumes) are not part of this export.
