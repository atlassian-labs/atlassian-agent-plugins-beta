import { type Connector } from './connector.js';
import {
  failedFrom,
  readList,
  readNumber,
  readOptional,
  readRecord,
  readString,
} from './parse-fields.js';
import type {
  BitbucketRepository,
  OpenPullRequest,
  OpenPullRequestRead,
  PullRequestDraft,
  PullRequestWriter,
  PullRequestWrite,
} from './pull-request-writer.js';

export function createConnectorPullRequestWriter(connector: Connector): PullRequestWriter {
  return {
    async findOpen(repository, sourceBranch): Promise<OpenPullRequestRead> {
      const answer = await connector.call('executeRead', {
        name: 'listBitbucketRepoPullRequests',
        inputs: {
          ...repositoryInputs(repository),
          state: 'OPEN',
          q: `source.branch.name = ${JSON.stringify(sourceBranch)}`,
        },
        responseFields: [
          'values.id',
          'values.links.html.href',
          'values.destination.repository.uuid',
        ],
      });
      if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
      try {
        const [first] = parseOpenPullRequests(answer.value);
        return first === undefined ? { kind: 'none' } : { kind: 'open', ...first };
      } catch (error) {
        return failedFrom(error);
      }
    },

    async create(draft): Promise<PullRequestWrite> {
      const answer = await connector.call('executeWrite', {
        name: 'createBitbucketRepoPullRequest',
        inputs: {
          ...repositoryInputs(draft.repository),
          title: draft.title,
          sourceBranch: draft.sourceBranch,
          description: draft.description,
          ...targetInputs(draft),
        },
        responseFields: ['id', 'links.html.href', 'destination.repository.uuid'],
      });
      if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
      try {
        return { kind: 'written', ...parsePullRequest(readData(answer.value), 'data') };
      } catch (error) {
        return failedFrom(error);
      }
    },

    async update(pullRequest, draft): Promise<PullRequestWrite> {
      const answer = await connector.call('executeWrite', {
        name: 'updateBitbucketRepoPullRequest',
        inputs: {
          ...repositoryInputs(draft.repository),
          prId: pullRequest.id,
          title: draft.title,
          description: draft.description,
          ...targetInputs(draft),
        },
        responseFields: ['id'],
      });
      if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
      return { ...pullRequest, kind: 'written' };
    },
  };
}

function repositoryInputs({ workspace, repository }: BitbucketRepository) {
  return { workspaceId: workspace, repoId: repository };
}

function targetInputs({ targetBranch }: PullRequestDraft) {
  return targetBranch === null ? {} : { targetBranch };
}

function readData(answer: unknown): unknown {
  return readRecord(answer, 'answer').data;
}

function parseOpenPullRequests(answer: unknown): OpenPullRequest[] {
  const data = readRecord(readData(answer), 'data');
  return readList(data.values, 'data.values', parsePullRequest);
}

function parsePullRequest(value: unknown, path: string): OpenPullRequest {
  const pullRequest = readRecord(value, path);
  const links = readRecord(pullRequest.links, `${path}.links`);
  const html = readRecord(links.html, `${path}.links.html`);
  const repositoryUuid = readRepositoryUuid(pullRequest.destination, `${path}.destination`);
  return {
    id: readNumber(pullRequest.id, `${path}.id`),
    url: readString(html.href, `${path}.links.html.href`),
    ...(repositoryUuid === undefined ? {} : { repositoryUuid }),
  };
}

function readRepositoryUuid(destination: unknown, path: string): string | undefined {
  const repository = readOptional(destination, path, readRecord)?.repository;
  const uuid = readOptional(repository, `${path}.repository`, readRecord)?.uuid;
  return readOptional(uuid, `${path}.repository.uuid`, readString);
}
