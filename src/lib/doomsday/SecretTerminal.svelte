<section class="doomsday__panel doomsday__terminal" data-panel="terminal" hidden>
    <p class="doomsday__label doomsday__eyebrow" data-beat>EUPHORIA-7X-2026 / local archive</p>
    <h2 id="terminal-heading" tabindex="-1" data-beat>Secret terminal</h2>
    <div class="terminal__console" data-beat>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (The bounded transcript is independently scrollable by keyboard.) -->
        <div class="terminal__log" role="log" aria-label="Terminal output" tabindex="0" aria-relevant="additions">
            <!-- The production reference preserves spaces here in a pre-wrapped transcript. -->
            {' '}<p>Archive connection established. The console listens for verbs.</p>{' '}
        </div>
        <form class="terminal__form">
            <label for="terminal-command" aria-hidden="true">7X&gt;</label>
            <input id="terminal-command" type="text" inputmode="text" enterkeyhint="send" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="80" aria-label="Terminal command" placeholder="Type a command">
            <button class="doomsday__action" type="submit">Run</button>
        </form>
    </div>
    <div class="doomsday__actions" data-beat>
        <button class="doomsday__action doomsday__final-link" type="button" data-open="revelation" hidden>View revelation</button>
        <button class="doomsday__secondary" type="button" data-open="receiver">Tune receiver</button>
    </div>
</section>
