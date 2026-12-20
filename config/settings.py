"""Connection settings and list schema for the Assessment Hub database.

Credentials are read from the environment or the local .env file and are never
stored here. The list definitions (LISTS) are the single source of truth for
what scripts/create_sharepoint_lists.py creates and validates.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = PROJECT_ROOT / ".env"
LOG_DIR = PROJECT_ROOT / "logs"

GUID = re.compile(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", re.IGNORECASE)


class ConfigError(Exception):
    """The environment configuration is missing or invalid."""


@dataclass(frozen=True)
class Settings:
    tenant_id: str
    client_id: str
    client_secret: str = field(repr=False)
    site_host: str
    site_path: str


def load_settings() -> Settings:
    """Read and validate the configuration, reporting every problem at once."""
    load_dotenv(ENV_FILE)
    tenant_id = os.getenv("TENANT_ID", "").strip()
    client_id = os.getenv("CLIENT_ID", "").strip()
    client_secret = os.getenv("CLIENT_SECRET", "").strip()
    site_url = os.getenv("SHAREPOINT_SITE_URL", "").strip()

    problems = []
    for name, value in (("TENANT_ID", tenant_id), ("CLIENT_ID", client_id)):
        if not value:
            problems.append(f"{name} is empty.")
        elif not GUID.fullmatch(value):
            problems.append(f"{name} is not a valid GUID.")

    if not client_secret:
        problems.append("CLIENT_SECRET is empty.")
    elif GUID.fullmatch(client_secret):
        problems.append(
            "CLIENT_SECRET looks like the Secret ID. Use the secret's Value column instead."
        )

    url = urlparse(site_url)
    if url.scheme != "https" or not (url.hostname or "").endswith(".sharepoint.com"):
        problems.append("SHAREPOINT_SITE_URL must look like https://<tenant>.sharepoint.com/sites/<site>.")

    if problems:
        raise ConfigError(f"Fix these values in {ENV_FILE}:\n  - " + "\n  - ".join(problems))

    return Settings(tenant_id, client_id, client_secret, url.hostname, url.path.rstrip("/"))


# --------------------------------------------------------------------------
# Column builders: each returns a Microsoft Graph columnDefinition.
# --------------------------------------------------------------------------

def _column(name, description, kind, facet, *, required=False, default=None, indexed=False, unique=False):
    column = {
        "name": name,
        "displayName": name,
        "description": description,
        "required": required,
        "indexed": indexed or unique,  # SharePoint only enforces uniqueness on indexed columns
        "enforceUniqueValues": unique,
        kind: facet,
    }
    if default is not None:
        column["defaultValue"] = {"value": str(default)}
    return column


def text(name, description, **options):
    return _column(name, description, "text", {"allowMultipleLines": False, "maxLength": 255}, **options)


def note(name, description, **options):
    facet = {"allowMultipleLines": True, "linesForEditing": 6, "textType": "plain"}
    return _column(name, description, "text", facet, **options)


def choice(name, description, choices, **options):
    facet = {"allowTextEntry": False, "choices": choices, "displayAs": "dropDownMenu"}
    return _column(name, description, "choice", facet, **options)


def number(name, description, **options):
    return _column(name, description, "number", {"decimalPlaces": "automatic", "displayAs": "number"}, **options)


def yes_no(name, description, *, default, **options):
    return _column(name, description, "boolean", {}, default=int(default), **options)


def date_time(name, description, **options):
    return _column(name, description, "dateTime", {"displayAs": "standard", "format": "dateTime"}, **options)


# --------------------------------------------------------------------------
# List schema: 3 lists, 46 custom columns (16 + 16 + 14).
# SharePoint's built-in Title column is not defined or counted here.
# --------------------------------------------------------------------------

LISTS = {
    "PL900_QuestionBank": {
        "description": "PL-900 Mastery Hub: assessment questions.",
        "columns": [
            text("QuestionID", "Unique question key", required=True, unique=True),
            note("Question", "Full question wording", required=True),
            note("OptionA", "Answer option A", required=True),
            note("OptionB", "Answer option B", required=True),
            note("OptionC", "Answer option C"),
            note("OptionD", "Answer option D"),
            text("CorrectAnswer", "Correct answer", required=True),
            note("Explanation", "Why the answer is correct"),
            choice(
                "Domain",
                "PL-900 domain",
                ["Business Value", "Platform Components", "Power Apps", "Power Automate", "Copilot Studio"],
                indexed=True,
            ),
            text("Topic", "Topic within the domain", required=True, indexed=True),
            choice("Difficulty", "Difficulty level", ["Easy", "Medium", "Hard"], indexed=True),
            choice(
                "QuestionType",
                "How the question is answered",
                ["Single Select", "Multiple Select", "True/False"],
                indexed=True,
            ),
            yes_no("IsBookmarked", "Bookmarked question", default=False),
            yes_no("IsActive", "Available for assessments", default=True, indexed=True),
            text("Source", "Where the question came from"),
            yes_no("ReviewRequired", "Question content needs review", default=False),
        ],
    },
    "PL900_AssessmentAttempts": {
        "description": "PL-900 Mastery Hub: one item per assessment attempt.",
        "columns": [
            text("AssessmentID", "Unique assessment key", required=True, unique=True),
            text("AssessmentName", "Name of the assessment", required=True),
            choice(
                "AssessmentMode",
                "Kind of assessment",
                [
                    "Quick Practice",
                    "Topic-wise Practice",
                    "Domain Assessment",
                    "Full Mock Exam",
                    "Weak Area Test",
                    "Daily Challenge",
                    "Custom Assessment",
                ],
                indexed=True,
            ),
            number("TotalQuestions", "Questions in the assessment", default=0),
            number("CorrectAnswers", "Questions answered correctly", default=0),
            number("IncorrectAnswers", "Questions answered incorrectly", default=0),
            number("Unanswered", "Questions left unanswered", default=0),
            number("Score", "Score achieved", default=0),
            number("TimeTaken", "Time taken in seconds", default=0),
            note("SelectedDomains", "Selected domains as JSON"),
            note("SelectedTopics", "Selected topics as JSON"),
            date_time("StartedAt", "When the assessment started", required=True, indexed=True),
            date_time("CompletedAt", "When the assessment was completed"),
            choice("Status", "Progress of the assessment", ["In Progress", "Completed", "Abandoned"], indexed=True),
            note("QuestionIDs", "Question order as JSON"),
            number("TargetScore", "Score to aim for", default=0),
        ],
    },
    "PL900_AssessmentAnswers": {
        "description": "PL-900 Mastery Hub: one item per question answered in an assessment.",
        "columns": [
            text("ResponseID", "Unique response key", required=True, unique=True),
            text("AssessmentID", "AssessmentID in PL900_AssessmentAttempts", required=True, indexed=True),
            text("QuestionID", "QuestionID in PL900_QuestionBank", required=True, indexed=True),
            note("QuestionTextSnapshot", "Question wording when it was answered"),
            note("SelectedAnswer", "Answer the user selected"),
            note("CorrectAnswer", "Correct answer when it was answered"),
            yes_no("IsCorrect", "Whether the answer was correct", default=False, indexed=True),
            yes_no("IsMarkedForReview", "Marked by the user for review", default=False),
            number("TimeSpent", "Time spent in seconds", default=0),
            choice("Confidence", "How sure the user was", ["Confident", "Not Sure", "Guessing"]),
            text("Domain", "Domain of the question", required=True, indexed=True),
            text("Topic", "Topic of the question", indexed=True),
            note("ExplanationSnapshot", "Explanation when it was answered"),
            date_time("AttemptedAt", "When the question was answered", required=True),
        ],
    },
}
