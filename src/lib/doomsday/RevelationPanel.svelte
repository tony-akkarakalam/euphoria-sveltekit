<script lang="ts">
  import EmblemArt from '#lib/EmblemArt.svelte';
</script>

<section class="doomsday__panel revelation" data-panel="revelation" hidden>
    <div class="revelation__light" aria-hidden="true"></div>
    <div class="revelation__emblem brand-art brand-art--main" aria-hidden="true">
        <EmblemArt />
        <span class="brand__glint"><span></span></span>
    </div>
    <h2 class="revelation__first" id="revelation-heading" tabindex="-1">YOU WERE NEVER <span>COUNTING DOWN</span> <span>TO THE END.</span></h2>
    <div class="revelation__seam" aria-hidden="true"></div>
    <p class="revelation__second">YOU WERE <span>COUNTING DOWN</span> <span class="revelation__ending">TO EUPHORIA.</span></p>
    <div class="revelation__actions">
        <button class="doomsday__secondary" type="button" data-open="revelation">Replay revelation</button>
    </div>
</section>
