import type { GarmentTemplate, Panel, PanelId } from '@/lib/garment-template';
import type { DesignElement, ImageElement } from '@/types/designer';

/** One piece of an uploaded print file, cut out and laid on its pattern panel. */
export type PanelArt = { panel: PanelId; src: string };

/** Only pictures this site serves are placed, so a link cannot pull an outside picture into the designer. */
const PAGE_PATH =
    /^\/(storage\/|designs\/previews\/|templates\/|orders\/[\w-]+\/files\/raster(\?|$))/;

/**
 * The drawn pages of an uploaded file, as one `raster` value for the designer link. Repeating the key
 * does not work: PHP keeps only the last one, and the page would open with the sleeves alone.
 */
export function pagesParam(pages: string[]): string {
    return pages.join(',');
}

/** Reads `pagesParam` back. */
export function uploadedPages(params: URLSearchParams): string[] {
    return (params.get('raster') ?? '')
        .split(',')
        .filter((path) => PAGE_PATH.test(path));
}

/**
 * Each piece fills its whole panel, because the picture already has the art where the cut line is.
 * They are locked: they are the cloth the customer adds to, and a stray drag would move the whole
 * print off the pattern.
 */
export function panelArtElements(
    art: PanelArt[],
    template: GarmentTemplate,
): ImageElement[] {
    return art.flatMap(({ panel: id, src }) => {
        const panel = template.panels.find((item) => item.id === id);

        return panel
            ? [
                  {
                      id: `upload-${id}`,
                      type: 'image' as const,
                      name: `Uploaded ${panel.label.toLowerCase()}`,
                      units: 'mm' as const,
                      panel: id,
                      src,
                      x: 0,
                      y: 0,
                      width: panel.widthMm,
                      height: panel.heightMm,
                      rotation: 0,
                      opacity: 1,
                      locked: true,
                      visible: true,
                      scaleX: 1,
                      scaleY: 1,
                  },
              ]
            : [];
    });
}

/** Art laid over a whole piece is meant to run past the cut line, so nothing is lost when it is trimmed. */
export function coversPanel(element: DesignElement, panel: Panel): boolean {
    return (
        !element.rotation &&
        element.x <= 0.5 &&
        element.y <= 0.5 &&
        element.x + element.width >= panel.widthMm - 0.5 &&
        element.y + element.height >= panel.heightMm - 0.5
    );
}
