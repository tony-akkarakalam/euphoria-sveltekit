<script lang="ts">
    import { resolve } from '$app/paths';
    import { page } from '$app/state';
    import IntroDialog from '#lib/intro/IntroDialog.svelte';
    import LandingPage from '#lib/landing/LandingPage.svelte';
</script>

{#if page.status >= 500 && page.url.pathname.replace(/\/$/, '') === resolve('/').replace(/\/$/, '')}
    <!-- Keep the original landing accessible when the teaser chunk fails during hydration. -->
    <IntroDialog />
    <LandingPage />
{:else}
    <main>
        <h1>{page.status}</h1>
        <p>{page.error?.message}</p>
    </main>
{/if}
