<script lang="ts">
  import EmblemArt from '#lib/EmblemArt.svelte';
</script>

<div class="intro__gate">
    <p class="intro__edition">Edition 09 · 2027</p>
    <div class="intro__entry">
        <span class="intro__host" aria-hidden="true">RAJAGIRI</span>
        <button class="intro__enter" type="button" aria-label="Start the Euphoria intro">
            <span class="intro__medallion brand-art brand-art--main">
                <EmblemArt draggable={false} />
                <span class="intro__sheen brand__glint" aria-hidden="true"></span>
            </span>
            <span class="intro__cue">TAP TO ENTER</span>
        </button>
    </div>
</div>
