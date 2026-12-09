export const welcome = {
    "id": "welcome",
    "project": "example",
    "name": "Welcome",
    "description": "Sent once when a person opens an account.",
    "theme": "dream-studio",
    "lang": "en",
    "variables": [
        {
            "name": "firstName",
            "description": "The person's first name.",
            "sample": "Alex"
        },
        {
            "name": "url",
            "description": "The address of the first page to open.",
            "sample": "https://app.example.com/start?token=EXAMPLE-TOKEN-1234"
        },
        {
            "name": "tip",
            "description": "An optional tip; empty hides its note.",
            "sample": "Reply to this mail if you need a hand."
        }
    ],
    "subject": "Welcome, {{firstName}}",
    "preheader": "Your account is ready.",
    "blocks": [
        {
            "type": "heading",
            "text": "Welcome, {{firstName}}"
        },
        {
            "type": "paragraph",
            "content": "Your account is ready. Open your first page to begin."
        },
        {
            "type": "button",
            "label": "Get started",
            "url": "{{url}}"
        },
        {
            "type": "note",
            "content": "{{tip}}",
            "when": "tip"
        }
    ]
};
export const templates = [welcome];
