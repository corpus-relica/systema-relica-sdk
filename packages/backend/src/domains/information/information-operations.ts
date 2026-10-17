/**
 * Information Domain Operations
 *
 * Provides domain-specific methods for Information operations.
 * Information entities are documents, notes, datasets (quintessential
 * type 970002, ⊂ ASPECT 790229 — own detected category since
 * systema-relica#866; first-class search domain per #179).
 *
 * The information cone overlaps the aspect cone by construction —
 * aspect searches legitimately return the same UIDs. Consumers dedupe
 * by UID with most-specific domain first (`information` before
 * `aspect`), same as the occurrence ⊂ state ⊂ relation pattern.
 *
 * A piece of information (a note, a report) is a value of an information
 * kind, not an individual (systema-relica#1121): `record` makes one,
 * `describe` and `presentOn` add to it, and `getPiece` / `getAbout` read
 * them (#200).
 */

import {
  CommittedStep,
  EntityData,
  InformationLink,
  InformationRef,
  PieceOfInformation,
  QuintessentialTypes,
  RecordInformationInput,
  RecordInformationResult,
  ScriptRefusedError,
  ScriptStep,
  ScriptUncertainError,
  INFORMATION_ABOUT,
  IS_DESCRIBED_IN,
  IS_QUALIFICATION_OF,
  IS_SPECIALIZATION_OF,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations, WriteResult } from '../base/domain-operations';
import { SearchKindsOptions } from '../shared/search-kinds-options';
import { mapResolvedToEntityData } from '../../utils/resolved-mapper';

/**
 * A string a script passes as is. A value starting with `$` is a reference
 * to an earlier step, so a literal one is written `$$…`.
 */
function scriptLiteral(value: string): string {
  return value.startsWith('$') ? `$${value}` : value;
}

/** The UID a committed step answered under `key`: a UID, or the first of a list. */
function committedValueOf(step: CommittedStep | undefined, key: string): number | undefined {
  const value = step?.values?.[key];
  return Array.isArray(value) ? value[0] : value;
}

/** A pull scalar's value (`{ _factUid, value }`), or `undefined`. */
function scalarOf<T>(field: unknown): T | undefined {
  return (field as { value?: T } | undefined)?.value;
}

function refOf(item: Record<string, unknown>): InformationRef {
  return {
    uid: Number(scalarOf<number>(item.uid) ?? item._uid),
    name: scalarOf<string>(item.name) ?? '',
  };
}

/**
 * Information domain operation class
 *
 * Handles operations on Information (quintessential type 970002):
 * documents, notes, datasets.
 */
export class InformationOperations extends DomainOperations {
  /**
   * Get all subtypes (kinds) of INFORMATION.
   *
   * @example
   * const kinds = await sdk.information.getKinds();
   * // [{ lh_object_uid: 490211, lh_object_name: 'document', ... }, ...]
   */
  async getKinds(): Promise<any[]> {
    const response = await this.portal.subtypes(
      this.userToken,
      QuintessentialTypes.INFORMATION
    );
    return response.data?.subtypes || [];
  }

  /**
   * Search information kinds by name.
   *
   * GEL query: `?1 > IS_SPECIALIZATION_OF > INFORMATION` with text filter.
   *
   * @param term - substring to match against `lh_object_name`
   * @param options - optional `{ mode: 'contains' | 'prefix' | 'fuzzy' }`
   */
  async searchKinds(term: string, options?: SearchKindsOptions): Promise<any[]> {
    const query = `?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.INFORMATION}`;
    const response = await this.portal.queryExecute(
      this.userToken,
      query,
      {
        page: 1,
        pageSize: 5000,
        filterOptions: {
          search: {
            field: 'lh_object_name',
            term,
            mode: options?.mode || 'contains',
          },
        },
      }
    );
    const facts = response.data?.facts || [];
    if (!response.success || !Array.isArray(facts)) return [];
    return facts;
  }

  /**
   * Search individual information entities by name.
   *
   * Fetches the classification facts for the whole INFORMATION cone
   * (`GET /fact/classified?uid=970002&recursive=true`) and filters by
   * case-insensitive substring on `lh_object_name` client-side — the
   * classified endpoint has no server-side text filter. Each returned
   * fact carries the individual on the lh side and its kind on the rh
   * side (`lh_object_uid`/`lh_object_name`, `rh_object_uid`/`rh_object_name`).
   *
   * @param term - substring to match against `lh_object_name`
   *
   * @example
   * const facts = await sdk.information.searchIndividuals('proposal');
   * // [{ lh_object_uid: 1000003810, lh_object_name: 'TheProposalDraft',
   * //    rh_object_uid: 490211, rh_object_name: 'document', ... }]
   */
  async searchIndividuals(term: string): Promise<any[]> {
    const response = await this.portal.classified(
      this.userToken,
      QuintessentialTypes.INFORMATION
    );
    if (response?.success === false) return [];
    const facts = response?.data?.facts;
    if (!Array.isArray(facts)) return [];

    const normalized = term.toLowerCase();
    return facts.filter((f: any) =>
      f.lh_object_name?.toLowerCase().includes(normalized)
    );
  }

  /**
   * Create a new Information kind (subtype of INFORMATION).
   *
   * Dispatches `createKind` on INFORMATION (970002) via the archivist
   * method runtime. The new kind becomes a specialization of INFORMATION;
   * its UID is readable back via `getKinds()` / `searchKinds()` afterwards.
   *
   * @param data.name - Name of the new kind (required, non-empty)
   * @param data.description - Optional description
   * @returns Created Information kind entity
   *
   * @example
   * const specKind = await sdk.information.createKind({
   *   name: "specification",
   *   description: "Document prescribing requirements",
   * });
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      name: data.name,
      supertypeUid: QuintessentialTypes.INFORMATION,
    };
    if (data.description) params.description = data.description;

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.INFORMATION,
      'createKind',
      params,
      undefined,
      { collectionUid }
    );

    const newKindUid = response.entityUid;
    if (!newKindUid) {
      throw new Error('Failed to create kind — no entityUid in response');
    }

    await this.sdk.invalidateCache(QuintessentialTypes.INFORMATION);

    const token2 = this.sdk._resolveAuthContext().token;
    const readback = await this.portal.invokeMethod(token2, newKindUid, 'getEntity', {});
    const created = readback.entities?.[0];
    if (!created) {
      throw new Error('Failed to retrieve created kind');
    }
    return mapResolvedToEntityData(created);
  }

  /**
   * Record a piece of information about some things: a value of
   * `kindUid` with `text` as its definition, what it is about, and what
   * presents it, all or nothing.
   *
   * Runs one script, dry run then commit: `recordInformation` on the
   * kind, `relateTo` from each subject (`subject > 5046 > info` unless a
   * subject gives another relation from the 1273 cone) and `presentOn`
   * per carrier (`carrier > 4996 > info`). It always makes a new piece of
   * information, even when one of that name exists.
   *
   * @throws ScriptRefusedError when nothing was written: a step failed
   *   (`failedStep.message`, e.g. a kind that isn't information or a
   *   relation the subject can't play), or the commit was refused (`reason`)
   * @throws ScriptUncertainError when the commit may have been written.
   *   **Don't retry blindly**: a retry makes a second piece of information.
   *
   * @example
   * const { informationUid } = await sdk.information.record({
   *   name: 'Kitchen leak note',
   *   kindUid: NOTE,
   *   text: 'Dripping under the sink since Tuesday.',
   *   about: [faucetUid],
   * });
   */
  async record(input: RecordInformationInput): Promise<RecordInformationResult> {
    if (!input.name || input.name.trim() === '') {
      throw new Error('Name is required');
    }
    if (!input.kindUid) {
      throw new Error('kindUid is required');
    }

    const subjects = (input.about ?? []).map((about) =>
      typeof about === 'number'
        ? { subjectUid: about, relationUid: IS_DESCRIBED_IN as number }
        : { subjectUid: about.subjectUid, relationUid: about.relationUid ?? IS_DESCRIBED_IN }
    );
    const carriers = input.carriers ?? [];

    const recordArgs: Record<string, unknown> = { name: scriptLiteral(input.name) };
    if (input.text !== undefined) recordArgs.text = scriptLiteral(input.text);
    const steps: ScriptStep[] = [
      { let: 'info', target: input.kindUid, method: 'recordInformation', args: recordArgs },
      ...subjects.map(({ subjectUid, relationUid }) => ({
        target: subjectUid,
        method: 'relateTo',
        args: { relationUid, targetUid: '$info' },
      })),
      ...carriers.map((carrierUid) => ({
        target: '$info',
        method: 'presentOn',
        args: { carrierUid },
      })),
    ];

    const { token, collectionUid } = this.getMethodInvocationContext();
    const options = { collectionUid };

    const run = await this.portal.dryRunScript(token, steps, undefined, options);
    if (!run.ok || !run.key) {
      throw new ScriptRefusedError(
        run.failedStep?.message ?? 'The dry run failed',
        'dry-run',
        run.failedStep,
        run.validation
      );
    }
    if (run.validation && !run.validation.valid) {
      throw new ScriptRefusedError(
        run.validation.message ?? "Submit's check refused what it would write",
        'invalid',
        undefined,
        run.validation
      );
    }

    const commit = await this.portal.commitScript(token, steps, run.key, undefined, options);
    if (commit.outcome === 'refused') {
      throw new ScriptRefusedError(commit.message, commit.reason, commit.failedStep, commit.validation);
    }

    // Written, or maybe written: either way the touched things may have changed
    for (const uid of [input.kindUid, ...subjects.map((s) => s.subjectUid), ...carriers]) {
      await this.sdk.invalidateCache(uid);
    }
    if (commit.outcome === 'uncertain') {
      throw new ScriptUncertainError(commit.message);
    }

    const informationUid = committedValueOf(commit.steps[0], 'information');
    if (informationUid == null) {
      throw new Error('record: the commit answered no information UID');
    }
    return { informationUid };
  }

  /**
   * Say that a piece of information is about a subject: `subject > 5046 >
   * info` through the piece's `describes`, which writes nothing when the
   * fact exists. With another `relationUid` from the 1273 cone, `relateTo`
   * on the subject writes it, and refuses a fact that already exists.
   *
   * @returns The UIDs of the facts written: `[]` when it already existed
   * @throws MethodInvokeError when refused (422, e.g. a relation the
   *   subject can't play, or an existing fact through `relateTo`)
   */
  async describe(
    informationUid: number,
    subjectUid: number,
    options?: { relationUid?: number }
  ): Promise<WriteResult> {
    const relationUid = options?.relationUid ?? IS_DESCRIBED_IN;
    const result =
      relationUid === IS_DESCRIBED_IN
        ? await this.invokeWrite(informationUid, 'describes', { subjectUid }, [subjectUid])
        : await this.invokeWrite(subjectUid, 'relateTo', { relationUid, targetUid: informationUid }, [informationUid]);
    return { factUids: result.createdFacts ?? [] };
  }

  /**
   * Present a piece of information on a carrier, an individual physical
   * object: `carrier > 4996 > info`. Writes nothing when the fact exists.
   *
   * @returns The UIDs of the facts written: `[]` when it already existed
   * @throws MethodInvokeError when refused
   */
  async presentOn(informationUid: number, carrierUid: number): Promise<WriteResult> {
    const result = await this.invokeWrite(informationUid, 'presentOn', { carrierUid }, [carrierUid]);
    return { factUids: result.createdFacts ?? [] };
  }

  /**
   * Read a piece of information: its name, text, kinds, subjects (each
   * with its relation) and carriers. Reads `get(uid)`, which answers this
   * model for a piece of information (systema-relica#1360), and flattens
   * its pull scalars.
   *
   * @throws Error when `uid` isn't a piece of information
   */
  async getPiece(uid: number): Promise<PieceOfInformation> {
    const entity = await this.sdk.get(uid);
    if (!Array.isArray(entity.kinds)) {
      throw new Error(`${uid} is not a piece of information`);
    }
    const list = (field: unknown): Record<string, unknown>[] => (Array.isArray(field) ? field : []);

    return {
      uid: entity._uid,
      name: scalarOf<string>(entity.name) ?? '',
      text: scalarOf<string>(entity.text) ?? '',
      kinds: list(entity.kinds).map(refOf),
      subjects: list(entity.subjects).map(
        (subject): InformationLink => ({
          ...refOf(subject),
          relationUid: Number(scalarOf<number>(subject.relationUid)),
          relation: scalarOf<string>(subject.relation) ?? '',
        })
      ),
      carriers: list(entity.carriers).map(refOf),
    };
  }

  /**
   * The pieces of information about a thing: everything that is `subject
   * > 1273-cone > info` where info is a piece of information, each with
   * the relation as stored. Things "depicted in" a file aren't included:
   * a file is not a value of an information kind.
   *
   * One GEL query, whose result is its last statement:
   * `?1.info > 1726 > ?2` then `subject > 1273 > ?1.info`.
   *
   * @param options.page - from 1 (default 1)
   * @param options.pageSize - default 100
   * @throws Error when the query is refused (not an empty list)
   */
  async getAbout(
    subjectUid: number,
    options?: { page?: number; pageSize?: number }
  ): Promise<InformationLink[]> {
    const query = `?1.info > ${IS_QUALIFICATION_OF} > ?2\n${subjectUid} > ${INFORMATION_ABOUT} > ?1.info`;
    const response = await this.portal.queryExecute(this.userToken, query, {
      page: options?.page ?? 1,
      pageSize: options?.pageSize ?? 100,
    });
    if (!response.success) {
      throw new Error(`getAbout(${subjectUid}): ${response.error ?? 'the query was refused'}`);
    }

    const facts: Array<Record<string, unknown>> = response.data?.facts ?? [];
    const seen = new Set<string>();
    const links: InformationLink[] = [];
    for (const fact of facts) {
      // A piece of several kinds may come back once per kind
      const key = `${fact.rh_object_uid}:${fact.rel_type_uid}`;
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({
        uid: Number(fact.rh_object_uid),
        name: String(fact.rh_object_name ?? ''),
        relationUid: Number(fact.rel_type_uid),
        relation: String(fact.rel_type_name ?? ''),
      });
    }
    return links;
  }
}
