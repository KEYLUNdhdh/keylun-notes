<script lang="ts">
import Icon from "@components/common/icon.svelte";

const contacts = [
    { name: "邮箱", value: "yexinnan20070127@gmail.com", "icon": "fa6-solid:envelope", email: true },
    { name: "QQ", value: "2724327894", "icon": "fa6-brands:qq" },
];

let feedback = $state<Record<string, string>>({});

async function copyContact(value: string) {
    try {
        await navigator.clipboard.writeText(value);
        feedback[value] = "已复制";
    } catch {
        feedback[value] = "请手动复制";
    }
    setTimeout(() => delete feedback[value], 2000);
}
</script>

<ul class="divide-y divide-(--line-divider)">
    {#each contacts as contact}
        <li class="flex flex-wrap items-center gap-4 py-5">
            <div class="flex items-center gap-3 min-w-0 flex-1 basis-68">
                <div class="flex items-center justify-center shrink-0 size-11 rounded-xl bg-(--btn-regular-bg) text-(--primary)">
                    <Icon icon={contact.icon} size="xl" />
                </div>
                <div class="min-w-0">
                    <h2 class="text-sm font-medium text-75 mb-1">{contact.name}</h2>
                    {#if contact.email}
                        <a href={`mailto:${contact.value}`} class="text-90 underline decoration-(--primary) underline-offset-4 hover:text-(--primary) wrap-anywhere select-all">{contact.value}</a>
                    {:else}
                        <span class="text-90 tabular-nums select-all">{contact.value}</span>
                    {/if}
                </div>
            </div>
            <button
                type="button"
                class="btn-regular h-10 w-24 rounded-lg text-sm max-sm:grow"
                disabled={!!feedback[contact.value]}
                aria-live="polite"
                onclick={() => copyContact(contact.value)}
            >
                {feedback[contact.value] ?? `复制${contact.name}`}
            </button>
        </li>
    {/each}
</ul>
