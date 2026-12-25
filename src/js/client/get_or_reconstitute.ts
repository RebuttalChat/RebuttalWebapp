import { RebuttalClientInternal, ReconstituteValues } from "../types";

export function get_or_reconstitute(this: RebuttalClientInternal, id: string, template: string, values: ReconstituteValues) {
    values.client = this.connection_id;
    return this.get_app().get_or_reconstitute(id, template, values);
};