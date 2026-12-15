import Handlebars from '../../../vendor/handlebars.runtime.js';
import partialSpecs from '../../../compiled-templates/_partials.js';

export function registerPartials(): void {
  for (const [name, spec] of Object.entries(partialSpecs)) {
    Handlebars.registerPartial(
      name,
      Handlebars.template(spec as Parameters<typeof Handlebars.template>[0])
    );
  }
}

export default registerPartials;
