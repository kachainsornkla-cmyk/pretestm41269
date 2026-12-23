# Security Specification — ExamLock Firestore Rules

## 1. Data Invariants

1. **Exam Ownership Integrity**: An exam in `/exams/{examCode}` can only be created, updated, listed, or deleted by its verified `teacherId` (`request.auth.uid`). `examCode`, `teacherId`, and `createdAt` are strictly immutable after creation.
2. **No PII Leakage on Shared Documents**: `/exams/{examCode}` stores no teacher email or private contact info so students fetching an exam by exact `examCode` (`get`) cannot scrape PII. `list` on `/exams` is restricted to `resource.data.teacherId == request.auth.uid`.
3. **Master Gate Relational Sync**: Every session in `/exams/{examCode}/sessions/{sessionId}` must reference an existing parent `/exams/{examCode}` whose `teacherId` matches `incoming().teacherId`. On creation, the parent exam must be active (`isActive == true`) and `sessionId` must equal `request.auth.uid`.
4. **Anti-Tampering Violation Monotonicity**: Students can only increment (never decrease) their own `violationCount`, `tabSwitchCount`, `fullscreenExitCount`, `screenshotAttemptCount`, `shortcutAttemptCount`, and `totalAwaySeconds`.
5. **Strict State Machine & Terminal Locking**:
   - Once a session reaches `status == 'submitted'` or `status == 'terminated'`, students can NEVER update it again.
   - Once a session is `status == 'locked'`, a student CANNOT unlock themselves back to `'in_progress'`. Only the exam's `teacherId` can unlock a locked session or terminate any session.
6. **Immutable Violation Audit Log**: Violation documents in `/exams/{examCode}/sessions/{sessionId}/violations/{violationId}` are append-only by the student while their session is active (`in_progress` or `locked`). Neither students nor teachers can edit (`update: if false`) violation logs.
7. **Temporal Integrity & Path Hardening**: All document IDs are validated via `isValidId()`, all strings enforce `.size()` limits matching `firebase-blueprint.json`, and all `createdAt`/`updatedAt`/`startedAt`/`endedAt` timestamps must strictly equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Malicious Payload / Action | Expected Result |
|---|---------------|-------------|----------------------------|-----------------|
| 1 | **Identity Spoofing (Exam)** | `CREATE /exams/EX1001` | `teacherId: "other_teacher_uid"` (not `request.auth.uid`) | `PERMISSION_DENIED` |
| 2 | **Shadow Field Injection** | `CREATE /exams/EX1002` | Valid Exam + ghost field `isVerified: true` | `PERMISSION_DENIED` |
| 3 | **Client Timestamp Forgery** | `CREATE /exams/EX1003` | `createdAt: Timestamp(2020-01-01)` != `request.time` | `PERMISSION_DENIED` |
| 4 | **Blanket Exam Scraping** | `LIST /exams` | Query `/exams` without `where('teacherId', '==', uid)` | `PERMISSION_DENIED` |
| 5 | **Orphaned Session Creation** | `CREATE /exams/NONEXISTENT/sessions/stu1` | Parent exam does not exist | `PERMISSION_DENIED` |
| 6 | **Inactive Exam Entry** | `CREATE /exams/CLOSED1/sessions/stu1` | Parent exam has `isActive: false` | `PERMISSION_DENIED` |
| 7 | **Student Self-Unlock Cheat** | `UPDATE /exams/EX1001/sessions/stu1` | Student changes `status: 'locked'` -> `'in_progress'` | `PERMISSION_DENIED` |
| 8 | **Violation Counter Reset Cheat** | `UPDATE /exams/EX1001/sessions/stu1` | Student lowers `violationCount` from `2` to `0` | `PERMISSION_DENIED` |
| 9 | **Terminal State Bypass** | `UPDATE /exams/EX1001/sessions/stu1` | Student modifies session after `status == 'submitted'` | `PERMISSION_DENIED` |
| 10 | **Cross-Student Session Spy** | `GET /exams/EX1001/sessions/stu2` | `stu1` tries to read `stu2`'s session | `PERMISSION_DENIED` |
| 11 | **Violation Log Tampering** | `UPDATE /exams/EX1001/sessions/stu1/violations/v1` | Student tries to alter or delete their own violation log | `PERMISSION_DENIED` |
| 12 | **Unverified Email / Resource Poisoning** | `CREATE /exams/EX1004` | `email_verified: false` or 2000-char `title` string | `PERMISSION_DENIED` |
