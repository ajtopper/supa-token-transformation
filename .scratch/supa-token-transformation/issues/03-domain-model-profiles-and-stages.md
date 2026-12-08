# Define Transformation Profile multiplicity, Stage progression semantics, and Linked vs Unlinked Token behavior

Type: grilling
Status: open

## Question

Within an Actor's transformation configuration:
1. Can an Actor hold multiple independent Transformation Profiles (e.g., "Fase Demoníaca" and "Forma Bestial") or a single linear Transformation Profile with `1..10` Stages (defaulting to 3)?
2. Are Stages cumulative (Stage 2 inherits Stage 1 overrides/bonuses and stacks on top) or independent snapshots (Stage 2 completely replaces Stage 1, and reverting returns to Base State)?
3. How should transforming a Linked Token (`actorLink: true`) vs an Unlinked Token (`actorLink: false`) behave regarding:
   - Whether mutations touch the World Actor vs only the Token/synthetic Actor
   - Where Base State and Active Stage are stored so multiple unlinked copies of the same Actor on a Scene can transform independently without interfering with each other?
