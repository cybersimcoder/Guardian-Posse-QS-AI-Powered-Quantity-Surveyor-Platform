# Voice — Bidirectional AI Dialog Setup

The Talent Scout Phase-2 voice pipeline uses **ElevenLabs Conversational
AI** as the managed STT + LLM + TTS layer. We bridge Twilio Media Streams
to ElevenLabs's ConvAI WebSocket. No STT/LLM/TTS code lives in our repo.

## One-time ElevenLabs agent configuration

1. Sign into the ElevenLabs dashboard.
2. **Conversational AI → Agents → + New Agent**.
3. Voice: pick the recruiter voice you want. Any production voice works.
4. **First message / system prompt**: write the recruiter persona prompt
   here. EL appends conversation history automatically.
5. LLM: pick `gemini-2.0-flash` (or any model) — EL routes provider keys
   internally; we don't need to wire one through.
6. **Advanced → Audio settings** (this is the critical part for Twilio):
   - **Input format**:  `μ-law 8000 Hz`
   - **Output format**: `μ-law 8000 Hz`
7. Save. Copy the **Agent ID** from the URL (`/agents/<AGENT_ID>`).

## Wiring the Agent ID

Set the `ELEVENLABS_AGENT_ID` environment variable to the copied value.
B3 will additionally read per-sequence overrides from the database, but
the env var is the default fallback.

If `ELEVENLABS_AGENT_ID` is not set when a stream connects, the dialog
bridge is skipped and the call falls back to the existing recorded-
prompt flow (Twilio `<Say>` + recording).

## Smoke test (after B3)

1. Tag a contact, kick off an outbound call with `use_voice_dialog=true`.
2. Watch `[voice/stream]` logs for: `EL session opened`, `user_transcript`,
   `agent_response`.
3. After hang-up, the transcript JSON is persisted to
   `recruiter_calls.transcript` as `[{role, text, ts}, …]`.

## Cost note

EL ConvAI bills around $0.10/conversation-minute on top of Twilio's
~$0.013/min PSTN cost. A 5-minute screen is ~$0.55 all-in.
