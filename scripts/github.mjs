import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export const user = 'Priyanshu0512';

// gh uses the runner's built-in GH_TOKEN or a local GitHub CLI login.
export async function graphql(query, variables = {}) {
  const args = ['api', 'graphql', '-f', 'query=' + query];
  for (const [name, value] of Object.entries(variables)) {
    if (value != null) args.push('-f', name + '=' + value);
  }
  const { stdout } = await promisify(execFile)('gh', args, {
    timeout: 30000, maxBuffer: 8 * 1024 * 1024,
  });
  const { data, errors } = JSON.parse(stdout);
  if (errors?.length || !data?.user) throw new Error('Incomplete GitHub data');
  return data;
}

export async function publicStats(year) {
  // Every query is scoped to public activity. Never publish titles, names or private totals.
  const query = `query($after:String) {
    user(login:"${user}") {
      repositories(first:100, after:$after, privacy:PUBLIC, ownerAffiliations:[OWNER]) {
        pageInfo { hasNextPage endCursor }
        nodes {
          isFork createdAt stargazerCount
          languages(first:100, orderBy:{field:SIZE, direction:DESC}) {
            totalSize edges { size node { name } }
          }
        }
      }
      contributionsCollection(from:"${year}-01-01T00:00:00Z") {
        commitContributionsByRepository(maxRepositories:100) {
          repository { isPrivate }
          contributions { totalCount }
        }
      }
    }
    prs: search(query:"author:${user} is:pr is:public",type:ISSUE,first:1) { issueCount }
    issues: search(query:"author:${user} is:issue is:public",type:ISSUE,first:1) { issueCount }
  }`;
  let after, data;
  const repos = [];
  do {
    data = await graphql(query, { after });
    const { nodes, pageInfo } = data.user.repositories;
    repos.push(...nodes);
    after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (after);

  const commits = data.user.contributionsCollection.commitContributionsByRepository
    .filter(item => item.repository?.isPrivate === false)
    .map(item => item.contributions.totalCount);
  const original = repos.filter(repo => !repo.isFork);
  const stats = [
    ['TOTAL STARS', original.reduce((n,repo) => n + repo.stargazerCount, 0)],
    [year + ' COMMITS', commits.reduce((a,b) => a+b, 0)],
    ['TOTAL PULL REQUESTS', data.prs.issueCount],
    ['TOTAL ISSUES', data.issues.issueCount],
    [year + ' REPOS WITH COMMITS', commits.length],
  ];
  if (!original.length || stats.some(([,n]) => !Number.isSafeInteger(n) || n < 0)) {
    throw new Error('Incomplete public GitHub statistics');
  }
  return { year, stats, total:repos.length, original };
}
