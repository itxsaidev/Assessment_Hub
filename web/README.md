# Assessment Hub web app

Practice and mock exams for Microsoft certifications. PL-900 is the first one available.

React, TypeScript, Vite, Tailwind CSS and shadcn/ui. Reads and writes the three existing SharePoint lists through
Microsoft Graph, as the signed-in user.

## Set up sign-in (once)

The app signs people in with Microsoft and has no client secret. It needs its own app registration. Don't reuse
`WorkLogs-Python-Automation`: that one holds a secret and can manage every site in the tenant without a user.

1. In the [Entra admin center](https://entra.microsoft.com), go to **App registrations > New registration**.
   - Name: `PL900-Mastery-Hub-Web`
   - Supported accounts: this organization only
   - Redirect URI: **Single-page application (SPA)**, `http://localhost:5173/auth.html`
2. Under **Authentication**, add a second SPA redirect URI, `http://localhost:5173`. It's used after signing out.
3. Under **API permissions**, add the Microsoft Graph **delegated** permission `Sites.ReadWrite.All`. Grant admin consent
   if your tenant requires it. Delegated means the app can never do more than the signed-in person can.
4. Copy the **Application (client) ID** into `VITE_ENTRA_CLIENT_ID` in `web/.env.local`.

Everyone who uses the app needs edit access to the SharePoint site.

## Run

```powershell
cd web
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests in Microsoft Edge, against an in-memory copy of Graph |
| `npm run build` | Type check and production build in `dist/` |
| `npm run lint` | Lint |

Stop `npm run dev` before running the browser tests. Vite allows one development server per project folder.

## Host on Azure Static Web Apps

The repository root is the folder above this one. `.github/workflows/azure-static-web-apps.yml` checks and builds every
change. It publishes the `main` branch only once the repository variable `AZURE_DEPLOY` is `true`.

In the GitHub repository, under **Settings > Secrets and variables > Actions**, add:

| Name | Kind | Value |
| --- | --- | --- |
| `VITE_ENTRA_TENANT_ID` | Variable | Same as in `web/.env.local` |
| `VITE_ENTRA_CLIENT_ID` | Variable | Same as in `web/.env.local` |
| `VITE_SHAREPOINT_SITE_URL` | Variable | Same as in `web/.env.local` |
| `AZURE_STATIC_WEB_APPS_API_TOKEN` | Secret | The deployment token of the Static Web App |
| `AZURE_DEPLOY` | Variable | `true`, when you're ready to publish |

Vite reads the three `VITE_` values while building. Application settings in the Azure portal don't reach that step.

In Entra, add `https://<your address>/auth.html` and `https://<your address>` as **SPA** redirect URIs, and keep the localhost ones.

`public/staticwebapp.config.json` makes every page work after a refresh. Don't add `trailingSlash` to it: Azure would then
redirect `/auth.html`, and sign-in depends on that exact address. `/question-bank` and `/mock-exam` lead to `/questions` and `/exam`.

## How it fits together

```
src/
  auth/          Microsoft sign-in (MSAL, authorization code with PKCE)
  services/      Graph client (retries, error messages) and the typed list repository
  domain/        Question and assessment types and rules. certification.ts holds what is specific to PL-900
  features/      One folder per module
  components/    App shell and shadcn/ui
e2e/             Browser tests, the in-memory Graph and the test-only sign-in
```

To add a module: create a folder in `features/`, a route in `App.tsx` and an entry in `NAVIGATION` in
`components/layout/app-shell.tsx`.

## Questions still being prepared

**Question bank > To complete** lists the incomplete questions in `../import/pl900-questions-to-complete.json` that aren't in
SharePoint yet. Completing one locks what the source recorded, checks the new options and adds the question to SharePoint.
One with a `checkAnswer` reason is added as inactive and needing review. Their IDs are reserved, so a new question can't take one.
Restart `npm run dev` after changing the file. Production builds leave these questions out, because their files can be read without signing in.

Assessments must use `isReadyForAssessment` in `src/domain/question.ts` to choose questions: active, reviewed and complete.

## Quick practice

**Quick practice** asks a random mix of ready questions and shows the answer and explanation after each one. The progress is kept in
`sessionStorage`, so it survives a refresh or a visit to another page, but not closing the tab. It holds no correct answers until the practice ends.

- `src/features/assessment/` has what it shares with the mock exam: the options, the answer review, the score, and saving.
- `src/domain/session.ts` has the rules: marking, scoring, timing and the SharePoint items. Other assessment modules can use it as it is.
- `src/services/save-assessment.ts` saves the answers first and the attempt last, so a half-saved practice never shows on the dashboard.
  Saving again is safe, because it skips whatever is already in SharePoint.
- A question counts as correct only if every correct option is chosen and no other. Unanswered questions lower the score, and have no item in `PL900_AssessmentAnswers`.
- Retrying incorrect answers saves its own attempt, named "Quick practice retry".
- The browser downloads the correct answers with the questions. The page doesn't show them early, but browser tools can.

## Mock exam

**Mock exam** asks 50 random ready questions in 60 minutes. It can't start with fewer than 50. `src/domain/exam.ts` has the numbers and the rules.

- The clock is worked out from the saved start time, so a refresh can't reset it, and closing the page doesn't pause it.
  An exam left past its end is submitted as it stood at 60 minutes, the next time the app opens.
- Answers are kept in `localStorage` after every change, without the correct ones, until a new exam starts. They survive closing the browser, but stay on that computer.
- While an exam runs, `ExamGuard` sends every other page back to it, because the question bank would show the answers.
  Once it ends, `ExamGuard` saves it, and tries again when the app opens or the connection returns.
- It's saved with the mode "Full Mock Exam". The list has no column for the time allowed, so the name is "Mock exam (60 minutes)".

To prepare for another certification, describe it in `domain/certification.ts`: its domains, exam length and lists. The
app shows one certification at a time, and there's no screen to switch between them yet.

## What's kept in the browser

| Key | Where | What |
| --- | --- | --- |
| `pl900-quick-practice` | This tab | The practice in progress |
| `pl900-mock-exam` | This browser | The exam in progress, until it's saved and a new one starts |
| `assessment-hub-preferences` | This browser | Usual practice length, and whether exams open in full screen |

Progress holds question IDs and the user's own answers, not the correct ones. The questions themselves are downloaded
with their answers, so someone who knows the browser's developer tools can find them. Treat results as self-assessment.

## Conventions stored in SharePoint

- A question has two to five options, `OptionA` to `OptionE`.
- `CorrectAnswer` holds option letters separated by semicolons: `B` or `A;C`. True/False questions use A for True and B for False.
- `SelectedDomains` is a JSON list. It's `[]` for a mix, or names the domain a quick practice focused on.
- `IsMarkedForReview` is set on answers the user marked during a mock exam.
- `Score` and `TargetScore` are percentages from 0 to 100. `TimeTaken` and `TimeSpent` are seconds.
- The lists have no user column. Attempts belong to whoever is in SharePoint's built-in Created By column.
- `IsBookmarked` is stored on the question, so bookmarks are shared by everyone.
- Everyone with access to the site can open the lists in SharePoint and see all attempts and correct answers.
