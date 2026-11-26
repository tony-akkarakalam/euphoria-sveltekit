<script lang="ts">
  import BroadcastPanel from './BroadcastPanel.svelte';
  import ReceiverPanel from './ReceiverPanel.svelte';
  import SecretTerminal from './SecretTerminal.svelte';
  import RevelationPanel from './RevelationPanel.svelte';
</script>

<dialog class="doomsday" id="doomsday" aria-labelledby="broadcast-heading">
    <div class="doomsday__shell">
        <header class="doomsday__header">
            <span class="doomsday__channel">EUPHORIA <span aria-hidden="true">/</span> 7X</span>
            <button class="doomsday__back" type="button" data-return>Return to Euphoria</button>
        </header>

        <BroadcastPanel />
        <ReceiverPanel />
        <SecretTerminal />
        <RevelationPanel />
    </div>
</dialog>
