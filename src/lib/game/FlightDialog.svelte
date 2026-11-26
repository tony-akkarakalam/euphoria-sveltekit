<dialog class="signal-flight" aria-labelledby="flight-title">
        <div class="flight">
            <header class="flight__header">
                <h2 id="flight-title">Last Signal</h2>
                <button class="signal-button signal-button--quiet" data-pause>Pause</button>
            </header>
            <dl class="flight__hud">
                <div><dt>Score</dt><dd data-score>0</dd></div>
                <div><dt>Survival</dt><dd data-elapsed>0:00</dd></div>
                <div><dt>Energy</dt><dd data-energy>0</dd></div>
                <div><dt>Combo</dt><dd data-combo>×1</dd></div>
                <div><dt>Hull</dt><dd data-hull>3</dd></div>
                <div><dt>Best</dt><dd data-best>—</dd></div>
            </dl>
            <div class="flight__deck" data-steering="keys">
                <div class="flight__stage">
                    <canvas data-field width="720" height="900" tabindex="0" aria-label="Flight field."></canvas>
                    <div class="flight__feedback" data-feedback aria-hidden="true"></div>
                </div>
                <div class="flight__controls" inert>
                    <div class="flight__stick" role="group" aria-label="Steering joystick" data-joystick><span aria-hidden="true"></span></div>
                    <div class="flight__pad" role="group" aria-label="Direction pad" data-direction-pad>
                        <button type="button" data-vector="-1,-1" aria-label="Steer up-left">↖</button>
                        <button type="button" data-vector="0,-1" aria-label="Steer up">↑</button>
                        <button type="button" data-vector="1,-1" aria-label="Steer up-right">↗</button>
                        <button type="button" data-vector="-1,0" aria-label="Steer left">←</button>
                        <span class="flight__pad-center" aria-hidden="true"></span>
                        <button type="button" data-vector="1,0" aria-label="Steer right">→</button>
                        <button type="button" data-vector="-1,1" aria-label="Steer down-left">↙</button>
                        <button type="button" data-vector="0,1" aria-label="Steer down">↓</button>
                        <button type="button" data-vector="1,1" aria-label="Steer down-right">↘</button>
                    </div>
                </div>
                <div class="flight__overlay" data-overlay hidden>
                    <div class="flight__card">
                        <p class="signal-type">EUPHORIA <b>/</b> Orbital relay</p>
                        <h3 data-flight-heading tabindex="-1">Link paused</h3>
                        <p data-flight-message role="status"></p>
                        <fieldset class="signal-steering" data-flight-steering hidden>
                            <legend>Flight controls</legend>
                            <input class="visually-hidden" type="radio" name="flight-steering" id="flight-joystick" value="joystick" data-steering>
                            <label for="flight-joystick">Joystick mode</label>
                            <input class="visually-hidden" type="radio" name="flight-steering" id="flight-keys" value="keys" data-steering checked>
                            <label for="flight-keys">Keys mode</label>
                        </fieldset>
                        <div class="signal-actions">
                            <button class="signal-button signal-button--lead" data-resume>Resume</button>
                            <button class="signal-button signal-button--lead" data-restart hidden>Restart</button>
                            <button class="signal-button signal-button--quiet" data-end>End run</button>
                            <button class="signal-button signal-button--quiet" data-exit>Return to briefing</button>
                        </div>
                    </div>
                </div>
            </div>
            <footer class="flight__footer"><span data-flight-mode>Practice</span><span>Orbital survival relay</span></footer>
        </div>
    </dialog>
