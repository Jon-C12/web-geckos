export const config = {
  // The account's home region. New-style AWS accounts block most services
  // everywhere else. deploy.yml must use the same region.
  region: 'us-east-2',

  // Set this once the domain is bought in Route 53, e.g. 'example.com' (no www).
  // While it is empty, the site uses its free cloudfront.net address.
  domain: '',

  // Gets an email when a month's AWS spending passes the limit.
  alertEmail: 'bandthegeckos@gmail.com',
  monthlyBudgetUsd: 1,

  // GitHub's identity for deploys from the main branch. Repositories created
  // after July 15, 2026 include the owner and repository IDs.
  githubSubject: 'repo:Jon-C12@190243216/web-geckos@1519951235:ref:refs/heads/main',
};
