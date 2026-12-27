import { designs } from './catalog.js';

export function initialContent() {
  return {
    home: {
      heroLead: 'Wear your',
      heroAccent: 'story.',
      heroText: 'Modern silhouettes, thoughtful details and a fit that feels like you. Discover fashion made with your style in mind.',
      founder: 'Arpita',
      studioTitle: 'A vision by Arpita',
      studioText: 'Shape Fashion Studio was founded around modern women’s fashion and the joy of feeling elegant in your own clothes.',
      studioMore: 'Explore a catalogue of necklines, silhouettes and finishing details, then bring your ideas to the studio.'
    },
    sections: [],
    designs: designs.map(d => ({...d}))
  };
}
