<script lang="ts">
    import { asset } from '$app/paths';
    import { onMount } from 'svelte';
    import IntroDialog from '#lib/intro/IntroDialog.svelte';
    import LandingPage from '#lib/landing/LandingPage.svelte';
    import DoomsdayDialog from '#lib/doomsday/DoomsdayDialog.svelte';
    import MetalCursor from '#lib/cursor/MetalCursor.svelte';
    import { startTeaser } from '#lib/intro/controller.ts';
    import type { PageProps } from './$types';

    const { data }: PageProps = $props();
    const emblem = asset('assets/images/logo-main-reference.png');

    onMount(startTeaser);
</script>

<svelte:head>
    <title>EUPHORIA 2027 | The End Is Only the Beginning</title>
    <meta name="description" content="EUPHORIA 2027. The final countdown has begun. A new era awaits.">
    <meta property="og:type" content="website">
    <meta property="og:title" content="EUPHORIA 2027 | The End Is Only the Beginning">
    <meta property="og:description" content="The final countdown has begun. A new era awaits.">
    {#if data.canonical}
        <link rel="canonical" href={data.canonical}>
        <meta property="og:url" content={data.canonical}>
    {/if}
    <meta property="og:image" content={data.socialImage ?? emblem}>
    <meta property="og:image:width" content="500">
    <meta property="og:image:height" content="500">
    <meta property="og:image:alt" content="The metallic green EUPHORIA festival emblem">
    <link rel="icon" href={asset('assets/images/favicon.png')} sizes="64x64" type="image/png">
    <link rel="preload" href={emblem} as="image" crossorigin="anonymous" fetchpriority="high">
</svelte:head>

<IntroDialog />
<LandingPage />
<DoomsdayDialog />
<MetalCursor />
