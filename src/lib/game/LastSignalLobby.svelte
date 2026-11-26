<script lang="ts">
    import { resolve } from '$app/paths';
</script>

<main class="signal-shell" data-lobby>
        <header class="signal-header">
            <span>EUPHORIA <b>/</b> 7X</span>
            <a class="signal-button signal-button--quiet" href={resolve("/")} data-sveltekit-reload>Return to Euphoria</a>
        </header>
        <section class="signal-hero" aria-labelledby="signal-title">
            <div class="signal-hero__copy">
                <p class="signal-type">Doomsday <b>/</b> The final transmission</p>
                <h1 id="signal-title">Last Signal</h1>
                <p>The orbital station is losing power. Fly into the debris field, recover energy, and keep the transmission alive.</p>
                <div class="signal-prize">
                    <h2>Play for glory. Win rewards.</h2>
                    <p>Top performers on the global leaderboard stand a chance to take home exciting prizes.</p>
                </div>
            </div>
            <div class="signal-records">
                <section class="signal-record" aria-labelledby="pilot-heading">
                    <h2 id="pilot-heading">Pilot identity</h2>
                    <p data-player-copy>Fly in practice or register to rank your runs.</p>
                    <dl class="signal-profile" data-profile hidden>
                        <div><dt>Pilot</dt><dd data-pilot>—</dd></div>
                        <div><dt>Personal best</dt><dd data-personal>—</dd></div>
                        <div><dt>Global rank</dt><dd data-rank>—</dd></div>
                    </dl>
                    <details data-history hidden>
                        <summary>Recent ranked flights</summary>
                        <ol class="signal-history" data-history-list></ol>
                    </details>
                    <div data-enlist>
                        <form data-register class="signal-form" method="post">
                            <label for="pilot-name">Unique pilot name</label>
                            <input id="pilot-name" name="name" minlength="3" maxlength="20" pattern={String.raw`[A-Za-z0-9_\-]{3,20}`} autocomplete="nickname" required aria-describedby="pilot-format">
                            <small id="pilot-format">3–20 letters, digits, underscores, or hyphens.</small>
                            <button class="signal-button" disabled>Register pilot</button>
                        </form>
                        <details>
                            <summary>Recover a pilot identity</summary>
                            <form data-recover class="signal-form" method="post">
                                <label for="pilot-id">Player ID</label>
                                <input id="pilot-id" name="id" maxlength="24" autocomplete="username" autocapitalize="off" spellcheck="false" required>
                                <label for="pilot-code">Recovery credential</label>
                                <input id="pilot-code" name="credential" type="password" maxlength="64" autocomplete="current-password" required>
                                <button class="signal-button" disabled>Recover identity</button>
                            </form>
                        </details>
                    </div>
                    <div class="signal-secret" data-credential hidden>
                        <p class="signal-type">Recovery record</p>
                        <p>Save both values somewhere private. This credential is shown once and is needed on another browser or device.</p>
                        <dl><dt>Player ID</dt><dd data-issued-id></dd><dt>Recovery credential</dt><dd data-issued-code></dd></dl>
                        <div class="signal-secret__actions">
                            <button type="button" class="signal-button" data-download-record>Download Recovery Record</button>
                            <button type="button" class="signal-button signal-button--quiet" data-dismiss-code>I’ve saved the record</button>
                        </div>
                    </div>
                    <button type="button" class="signal-button signal-button--lead" data-ranked-start hidden disabled>Start ranked flight</button>
                    <button type="button" class="signal-button signal-button--quiet" data-signout hidden>Sign out</button>
                    <p class="signal-message" role="status" data-account-message></p>
                </section>
                <section class="signal-record" aria-labelledby="ranking-heading">
                    <h2 id="ranking-heading">Global Top 10</h2>
                    <p class="signal-message" data-ranking-message role="status">Acquiring the shared record…</p>
                    <table class="signal-ranking" data-ranking hidden>
                        <thead><tr><th scope="col">Rank</th><th scope="col">Pilot</th><th scope="col">Score</th><th scope="col">Time</th><th scope="col">UTC date</th></tr></thead>
                        <tbody></tbody>
                    </table>
                </section>
            </div>
            <div class="signal-hero__plate" aria-hidden="true">
                <canvas data-star-chart width="440" height="550"></canvas>
                <span>Orbital survey <b>/</b> 7X</span>
            </div>
        </section>
        <section class="signal-brief" id="flight-brief" aria-labelledby="brief-title" tabindex="-1">
            <h2 id="brief-title">Flight brief</h2>
            <div>
                <p>Drag the joystick to steer in Joystick Mode. In Keys Mode, use the arrow keys, WASD or the touchscreen direction pad. Use P, Escape, or Pause to hold the run and change controls.</p>
                <p>Start with three hull sections. Silver-green fragments earn 100 points each, multiplied by a chain of up to five. Collect within six seconds to keep the chain. Bronze charges block one hit for up to six seconds.</p>
                <p>Survival earns 12 points per second. A close passage earns 30 once per asteroid. Impacts break the chain. Each wave leaves a route through the debris.</p>
            </div>
        </section>
        <fieldset class="signal-steering">
            <legend>Flight controls</legend>
            <input class="visually-hidden" type="radio" name="briefing-steering" id="briefing-joystick" value="joystick" data-steering>
            <label for="briefing-joystick">Joystick mode</label>
            <input class="visually-hidden" type="radio" name="briefing-steering" id="briefing-keys" value="keys" data-steering checked>
            <label for="briefing-keys">Keys mode</label>
        </fieldset>
        <div class="signal-actions">
            <button class="signal-button signal-button--lead" data-start disabled>Start game</button>
        </div>
        <p class="signal-hero__best signal-type" data-practice-best hidden></p>
    </main>
