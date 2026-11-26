<script lang="ts">
  import IntroFilm from './IntroFilm.svelte';
  import IntroGate from './IntroGate.svelte';
</script>

<dialog class="intro" aria-labelledby="intro-title" id="intro">
    <h2 class="visually-hidden" id="intro-title" tabindex="-1" autofocus>EUPHORIA: DOOMSDAY introduction</h2>
    <IntroFilm />
    <IntroGate />
    <button class="intro__skip" type="button"><span>Skip intro</span></button>
</dialog>
