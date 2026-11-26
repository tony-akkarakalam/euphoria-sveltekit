<section class="doomsday__panel doomsday__receiver" data-panel="receiver" hidden>
    <p class="doomsday__label doomsday__eyebrow" data-beat>EUPHORIA-7X-2026 / carrier search</p>
    <h2 id="receiver-heading" tabindex="-1" data-beat>Signal receiver</h2>
    <div class="receiver__body" data-beat>
        <div class="receiver__tuner">
            <label class="doomsday__label" for="carrier-frequency">Carrier frequency</label>
            <output class="receiver__reading" for="carrier-frequency" aria-live="off"><span data-frequency>71.2</span> <span class="receiver__unit">MHz</span></output>
            <div class="receiver__scale">
                <input type="range" id="carrier-frequency" min="712" max="720" step="1" value="712" aria-label="Carrier frequency" aria-valuetext="71.2 megahertz">
                <div class="receiver__ticks" aria-hidden="true"><span>71.2</span><span>71.6</span><span>72.0</span></div>
            </div>
            <div class="receiver__strength">
                <label class="doomsday__label" for="carrier-strength">Carrier strength</label>
                <meter id="carrier-strength" min="0" max="100" value="16"></meter>
            </div>
        </div>
        <div class="receiver__readout">
            <p class="doomsday__label" data-fragments>0 / 3 fragments recovered</p>
            <div role="status" aria-atomic="true">
                <p class="doomsday__margin-record" data-diagnostic hidden></p>
            </div>
            <div class="receiver__message" role="status" aria-atomic="true">
                <p class="doomsday__label" data-scan-state>Listening</p>
                <p class="receiver__message-title" data-scan-title></p>
                <p data-scan-copy>The carrier repeats in pairs. A gap separates each pair.</p>
                <p class="receiver__message-note" data-scan-note hidden></p>
            </div>
        </div>
    </div>
    <div class="doomsday__actions" data-beat>
        <button class="doomsday__secondary" type="button" data-open="broadcast">View broadcast</button>
        <button class="doomsday__action" type="button" data-open="terminal" hidden>Open terminal</button>
    </div>
</section>
