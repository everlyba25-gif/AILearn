# Loop Run Log — YOUR_PROJECT

Append one entry per run. Prune entries older than 30 days.

## Format

```json
{
  "run_id": "2026-06-09T08:15:00Z",
  "pattern": "daily-triage",
  "duration_s": 45,
  "items_found": 4,
  "actions_taken": 1,
  "escalations": 0,
  "tokens_estimate": 52000,
  "outcome": "report-only | fix-proposed | escalated | no-op"
}
```

## Recent Runs

<!-- Loop appends below this line -->{"run_id":"2026-07-10T16:30:00Z","pattern":"agent-native-goal","duration_s":600,"items_found":1,"actions_taken":1,"escalations":0,"tokens_estimate":45000,"outcome":"fix-proposed"}
{"run_id":"2026-07-10T17:55:00Z","pattern":"co-writer-goal","duration_s":900,"items_found":6,"actions_taken":6,"escalations":0,"tokens_estimate":80000,"outcome":"fix-proposed"}
