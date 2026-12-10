# Public guide detail

`GET /api/public/bridges/:guideId` accepts an exact positive BIGINT string. It needs no session and returns the same public data for every caller. A malformed ID returns 400. A missing, draft, pending, changes-requested, or hidden guide returns 404. Instructor deactivation alone leaves published content visible. Responses use `Cache-Control: no-store`; successful responses have no ETag.

## Example and field allowlist

The JSON uses the following shape. Values are illustrative.

```json
{
  "success": true,
  "data": {
    "guide": {
      "id": "12", "title": "Read and change a value through a pointer",
      "audience": "Beginners", "priorKnowledge": "Variables",
      "scopeNote": "Live local objects only",
      "createdAt": "2026-12-08T00:00:00.000Z", "updatedAt": "2026-12-08T02:00:00.000Z"
    },
    "subject": { "id": "1", "title": "Programming" },
    "lesson": { "id": "2", "subjectId": "1", "title": "Pointers" },
    "author": { "displayName": "Example instructor" },
    "primaryMaterial": {
      "title": "Course text", "creator": "Example author", "edition": "2",
      "section": "Pointers", "url": "https://example.org/textbook"
    },
    "requirements": [{
      "id": "3", "position": 1, "description": "Trace a read and a write",
      "overallAssessment": "The worksheet covers reads", "gapStatus": "unresolved",
      "unresolvedGap": "More write practice is needed", "supplementResourceId": null
    }],
    "resources": [{
      "id": "4", "title": "Worksheet", "description": "Pointer reads", "attribution": "Example instructor",
      "rightsDeclaration": "Shared by the author", "resourceRole": "main_alternative",
      "resourceType": "uploaded_pdf", "languageNote": "English", "editionNote": null,
      "fileUrl": "/api/resources/4/file", "filename": "Worksheet.pdf",
      "mediaType": "application/pdf", "fileSizeBytes": "2048"
    }],
    "mappings": [{
      "requirementId": "3", "resourceId": "4", "coverageLevel": "partial",
      "readingLocation": "Page 2", "explanation": "Covers reads"
    }],
    "steps": [{
      "id": "5", "resourceId": "4", "position": 1, "purpose": "Trace a read",
      "readingInstruction": "Read page 2", "prerequisiteNote": null
    }],
    "questions": [{
      "id": "6", "requirementId": "3", "position": 1, "prompt": "What does *p read?",
      "explanation": "It reads the pointed-to value.",
      "options": [
        { "id": "7", "position": 1, "text": "The pointed-to value", "isCorrect": true },
        { "id": "8", "position": 2, "text": "The address", "isCorrect": false }
      ]
    }]
  }
}
```

An external resource has the same descriptive fields and `externalUrl` in place of the PDF-specific fields. Optional metadata may be null, including subject and lesson for legacy unclassified guides. `createdAt` and `updatedAt` describe the guide and its content. Reviewer details and publication attestations are private.

Requirements, study steps, questions, and options use their saved positions. Resources use numeric ID order. Mappings use requirement order then resource ID. An absent mapping is unassessed. An explicit `not_covered` is a recorded assessment. The instructor's overall assessment and unresolved gap appear separately from each resource-specific mapping and reading location. The API never invents missing assessments or answers. The answer key and explanation are available for local self-study reveals. The backend does not accept or save learner answers or grades.

## Resource access and visibility

The database snapshot covers the guide and children, with published visibility enforced on the parent query. Later requests read current state. A later anonymous PDF request rechecks visibility at the existing controlled endpoint. If a file is missing on disk, that endpoint handles the error. Guide detail does not scan files. Completed downloads and already returned external URLs cannot be revoked.

External links use existing HTTP/HTTPS URL checks. The server does not fetch, proxy, or verify destination availability. Future frontend links opened in a new tab should use `rel="noopener noreferrer"`. Broken references or unsafe stored links return HTTP 503 with `PUBLIC_GUIDE_UNAVAILABLE`. Publication does not establish rights ownership, resource availability, academic correctness, or educational effectiveness.
