# Define Transformation Profile multiplicity, Stage progression semantics, and Linked vs Unlinked Token behavior

Type: grilling
Status: resolved

## Question

Within an Actor's transformation configuration:
1. Can an Actor hold multiple independent Transformation Profiles (e.g., "Fase Demoníaca" and "Forma Bestial") or a single linear Transformation Profile with `1..10` Stages (defaulting to 3)?
2. Are Stages cumulative (Stage 2 inherits Stage 1 overrides/bonuses and stacks on top) or independent snapshots (Stage 2 completely replaces Stage 1, and reverting returns to Base State)?
3. How should transforming a Linked Token (`actorLink: true`) vs an Unlinked Token (`actorLink: false`) behave regarding:
   - Whether mutations touch the World Actor vs only the Token/synthetic Actor
   - Where Base State and Active Stage are stored so multiple unlinked copies of the same Actor on a Scene can transform independently without interfering with each other?

## Answer

1. **Multiple Transformation Profiles per Actor**: An Actor can store multiple independent `Transformation Profile`s (each holding `1..10` Stages; the default creation workflow initializes 1 Profile with 3 Stages). At most one Profile/Stage (`Active Stage`) is active at a time on a target Token/Linked Actor.
2. **Independent Snapshots over Base State**: Stages are non-cumulative snapshots applied directly over the captured `Base State`. Switching between Stages (advancing, jumping directly, or stepping back) cleanly reverts the previous Stage's mutations and applies the target Stage. The editor should offer a "Duplicate Stage" helper for convenience.
3. **Linked vs. Unlinked Token Behavior**:
   - **Unlinked (`actorLink: false`)**: Mutates only the triggered `TokenDocument` and its synthetic `tokenDoc.actor` (`delta`). `Base State` and `Active Stage` live in `TokenDocument` flags so multiple copies of the same Actor on a Scene transform independently.
   - **Linked (`actorLink: true`)**: Mutates the World `Actor` and synchronizes all linked `TokenDocument`s of that Actor on the current Scene. `Base State` and `Active Stage` live in World `Actor` flags so reversion remains intact even if tokens are replaced/deleted, while `Transition Choreography` runs only on the triggered token.
