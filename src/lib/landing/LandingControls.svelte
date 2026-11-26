<script lang="ts">
  import { resolve } from '$app/paths';
</script>

<button class="landing__replay" type="button" aria-haspopup="dialog" aria-controls="intro" hidden>Replay intro</button>
<button class="landing__signal" type="button" aria-label="Inspect unidentified signal" aria-haspopup="dialog" aria-controls="doomsday" hidden>
    <span aria-hidden="true"></span>
</button>
<a class="landing__game" href={resolve('/last-signal.html')} data-sveltekit-reload>Play Last Signal - Game</a>
<span class="visually-hidden" role="status" id="emblem-status"></span>
