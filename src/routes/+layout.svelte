<script lang="ts">
    import type { Snippet } from 'svelte';
    import '#lib/styles/theme.css';
    import '#lib/styles/intro.css';
    import '#lib/styles/immersive.css';
    import '#lib/styles/countdown.css';
    import '#lib/styles/doomsday.css';
    import '#lib/styles/revelation.css';
    import '#lib/styles/discovery.css';
    import '#lib/styles/cursor.css';
    import '#lib/styles/last-signal-entry.css';

    let { children }: { children: Snippet } = $props();
</script>

{@render children()}
