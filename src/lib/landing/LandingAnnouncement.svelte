<script lang="ts">
  import EmblemArt from '#lib/EmblemArt.svelte';
  import CountdownDial from './CountdownDial.svelte';
</script>

<div class="landing__center">
    <div class="brand">
        <div class="brand__emblem">
            <button class="brand__button brand-art brand-art--main" type="button" aria-label="EUPHORIA Doomsday emblem. Reveal a reflection" disabled>
                <EmblemArt />
                <span class="brand__glint" aria-hidden="true"><span></span></span>
                <span class="brand__echo" aria-hidden="true"></span>
            </button>
        </div>
        <p class="brand__year">2027<button class="brand__year-trigger" type="button" aria-label="2027 edition. Illuminate the artwork" disabled></button></p>
    </div>
    <div class="announcement">
        <h1 id="announcement" tabindex="-1">THE END IS ONLY <span>THE BEGINNING.</span></h1>
        <p>The final countdown has begun. <span>A new era awaits.</span></p>
        <CountdownDial />
    </div>
</div>
