# Assessment Hub: SharePoint database provisioning

The web app that uses these lists is in [`web/`](web/README.md).

Creates and validates the three SharePoint lists behind the Assessment Hub app. PL-900 is its first certification:

| List | Holds | Unique key |
| --- | --- | --- |
| `PL900_QuestionBank` | Assessment questions | `QuestionID` |
| `PL900_AssessmentAttempts` | One item per assessment attempt | `AssessmentID` |
| `PL900_AssessmentAnswers` | One item per answered question | `ResponseID` |

`AssessmentID` and `QuestionID` in the answers list are text keys that point to the other two lists.
The 46 column definitions (16 + 16 + 14) are in `config/settings.py`.

## Setup

1. Create the environment (Python 3.10 or later):

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```

2. Register an app in the [Entra admin center](https://entra.microsoft.com), or reuse an existing one:
   - Under **API permissions**, add the Microsoft Graph **application** permission `Sites.Manage.All`.
   - Select **Grant admin consent**. This needs an administrator.
   - Under **Certificates & secrets**, create a client secret and copy its **Value**.

3. Copy `.env.example` to `.env` if it does not exist, and fill in all four values.

## Run

```powershell
# Show what would be created, without changing anything
.\.venv\Scripts\python.exe scripts\create_sharepoint_lists.py --dry-run

# Create what is missing, then read it all back and validate
.\.venv\Scripts\python.exe scripts\create_sharepoint_lists.py

# Validate the existing lists only, without changing anything
.\.venv\Scripts\python.exe scripts\create_sharepoint_lists.py --verify
```

Each run writes a log to `logs/`. It is safe to run again: existing lists, columns and items are never
deleted or altered. If an existing column differs from the schema, the report marks it `[FAIL]` and you
correct it in SharePoint.

**Default values:** Microsoft Graph accepted but did not save the defaults when the columns were created.
After creating lists on a new site, set the defaults marked `[FAIL]` in each list's settings, then run `--verify`.

| Exit code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Validation found differences |
| 2 | A value in `.env` is missing or invalid |
| 3 | Sign-in, permission or API error |

## Troubleshooting

| Message | Fix |
| --- | --- |
| `AADSTS7000215` | The secret is wrong. Use its Value, not its Secret ID. |
| `AADSTS7000222` | The secret has expired. Create a new one. |
| `AADSTS700016` | `CLIENT_ID` does not exist in this tenant. |
| HTTP 401 or 403 | `Sites.Manage.All` is missing or has no admin consent. |
| HTTP 404 | `SHAREPOINT_SITE_URL` is wrong. |

The script uses Microsoft Graph because SharePoint's own REST API does not accept app-only tokens
obtained with a client secret.
