export const chapters = [
  {id: "narrative", label: "Meaning", title: "What should it mean?", hint: "A memory, a person, a new beginning. A few words are enough.", choices: ["A fresh start", "Someone I love", "Hope and freedom"], placeholder: "I want to remember..."},
  {id: "styles", label: "Style", title: "What style feels like you?", hint: "Choose a direction or describe the lines you imagine.", choices: ["Minimal fine-line", "Botanical", "Abstract"], placeholder: "Delicate ink, open space..."},
  {id: "placement", label: "Placement", title: "Where would you wear it?", hint: "Choose a spot, describe your own, or decide later.", choices: ["Shoulder", "Forearm", "Wrist", "Undecided"], placeholder: "On the inside of my wrist..."},
];

export function begin() {
  return {page: "question", index: 0, editing: false, answers: {narrative: "", styles: "", placement: ""}};
}
export function advance(book, value) {
  if (book.page !== "question" || !value.trim()) return book;
  const answers = {...book.answers, [chapters[book.index].id]: value.trim()};
  if (book.editing || book.index === chapters.length - 1) return {...book, answers, page: "review", editing: false};
  return {...book, answers, index: book.index + 1};
}
export function edit(book, index) {
  return {...book, page: "question", index, editing: true};
}
export function cancelEdit(book) {
  return {...book, page: "review", editing: false};
}
