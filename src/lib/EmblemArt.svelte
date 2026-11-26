<script lang="ts">
    import { asset } from '$app/paths';

    let { draggable }: { draggable?: boolean } = $props();
</script>

<img src={asset('assets/images/logo-main-reference.png')} crossorigin="anonymous" width="500" height="500" alt="" {draggable}>
