# Merge Queue

> A graph and list of branches waiting to land on the target branch.

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| branches | QueueBranch[] | – | Ordered branches with id, name, commits, status, progress, added, removed, commit, and conflicts. |
| target | string | main | Target branch. |
| title | string | Merge queue | Heading. |
| onResolve | (branch: QueueBranch) => void | – | Called from a conflict row. |
| className | string | – | Root class. |
