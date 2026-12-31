// While the app is being made, React asks for this on every single part it draws, so that an error can say where the part
// was written. It took a third of the time of each drawing. Runs before React does, and never in a build for anybody.
if (__DEV__) console.createTask = undefined
