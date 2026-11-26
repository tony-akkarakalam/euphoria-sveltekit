<script lang="ts">
  import { resolve } from '$app/paths';
</script>

<section class="doomsday__panel doomsday__broadcast" data-panel="broadcast">
    <p class="doomsday__label doomsday__eyebrow" data-beat>Fictional emergency broadcast</p>
    <h2 id="broadcast-heading" tabindex="-1" data-beat>Global collapse<br> protocol initiated</h2>
    <div class="doomsday__dispatch" data-beat>
        <p class="doomsday__label">EUPHORIA-7X-2026</p>
        <p class="doomsday__dispatch-title">Unidentified signal detected</p>
        <p class="doomsday__label">Transmission status: incomplete</p>
    </div>
    <p class="doomsday__margin-record" data-beat><span class="doomsday__label">Relay margin / partial</span>
        The warning begins one step above the quiet edge.</p>
    <div class="doomsday__actions" data-beat>
        <button class="doomsday__action" type="button" data-open="receiver">Tune receiver</button>
        <button class="doomsday__secondary" type="button" data-open="terminal" hidden>Open terminal</button>
        <button class="doomsday__secondary doomsday__final-link" type="button" data-open="revelation" hidden>View revelation</button>
        <a class="doomsday__secondary doomsday__game" href={resolve('/last-signal.html')} data-sveltekit-reload>Last Signal - Game</a>
    </div>
</section>
