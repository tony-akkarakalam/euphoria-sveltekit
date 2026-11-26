<script lang="ts">
    import { asset } from '$app/paths';
    import { onMount } from 'svelte';
    import FlightDialog from '#lib/game/FlightDialog.svelte';
    import LastSignalLobby from '#lib/game/LastSignalLobby.svelte';
    import MetalCursor from '#lib/cursor/MetalCursor.svelte';
    import { startGame } from '#lib/game/controller.ts';
    import '#lib/game/last-signal.css';

    let root: HTMLDivElement;
    onMount(() => startGame(root));
</script>

<svelte:head>
    <title>Last Signal | EUPHORIA Doomsday</title>
    <meta name="description" content="Last Signal. The final transmission from EUPHORIA Doomsday.">
    <link rel="icon" href={asset('assets/images/favicon.png')} sizes="64x64" type="image/png">
    <link rel="preload" href={asset('assets/fonts/big-shoulders-display/big-shoulders-display-latin-800-normal.woff2')} as="font" type="font/woff2" crossorigin="anonymous">
    <link rel="preload" href={asset('assets/fonts/hanken-grotesk/hanken-grotesk-latin-wght-normal.woff2')} as="font" type="font/woff2" crossorigin="anonymous">
    <link rel="preload" href={asset('assets/fonts/jetbrains-mono/jetbrains-mono-latin-wght-normal.woff2')} as="font" type="font/woff2" crossorigin="anonymous">
</svelte:head>

<div class="signal-page" bind:this={root}>
    <LastSignalLobby />
    <FlightDialog />
</div>
<MetalCursor />
