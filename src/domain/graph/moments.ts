import { ContractError } from "./codec";
import { recordId } from "./identity";
import { occurrenceId } from "./recurrence";
import { momentData } from "./temporal-payloads";
/** Historical namespace survives unlinking the source intent. Check before entering IDB. */
export async function checkMomentIdentity(value: { readonly id: unknown; readonly data: unknown }): Promise<void> {
    const data = momentData(value.data);
    if (data.nominal && data.nominalIntent && await occurrenceId(data.nominalIntent, data.nominal) !== recordId(value.id)) throw new ContractError("The kept occurrence has an invalid semantic identity.");
}
