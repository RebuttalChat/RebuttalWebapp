import { RebuttalClientInternal, ReconstituteValues } from "../types";

export function reconstitute(this: RebuttalClientInternal, input: string, values: ReconstituteValues): HTMLElement {
    values.client = this.connection_id;
    return this.get_app().reconstitute(input, values);
};