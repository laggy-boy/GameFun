import com.gamefun.shadow.TrackCatalog;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class TrackCatalogTest {
    static int checks = 0;
    static void check(boolean value, String label) { checks++; if (!value) throw new AssertionError(label); }
    public static void main(String[] args) {
        List<TrackCatalog.Track> all = new ArrayList<>();
        for (int i = 0; i < 10000; i++) all.add(new TrackCatalog.Track("content://media/" + i, String.format("Song %05d.mp3", i), "device", "track:" + i));
        List<TrackCatalog.Track> library = TrackCatalog.merge(new ArrayList<>(), all, new HashSet<>());
        check(library.size() == 10000, "Scan retains all 10,000 MP3s");
        check(TrackCatalog.indexOf(library, "content://media/9999") == 9999, "Tracks beyond 50 remain selectable");
        library = TrackCatalog.merge(library, all, Set.of("device"));
        check(library.size() == 10000, "Rescanning does not duplicate files");
        List<TrackCatalog.Track> extra = List.of(new TrackCatalog.Track("content://document/alternate", "Alias.mp3", "manual", "track:9999"));
        library = TrackCatalog.merge(library, extra, Set.of());
        check(library.size() == 10000, "Equivalent file keys deduplicate across providers");
        library = TrackCatalog.merge(library, List.of(new TrackCatalog.Track("content://document/manual", "A favorite.mp3", "manual", "manual")), Set.of());
        check(library.size() == 10001, "Adding files has no cap");
        check(TrackCatalog.indexOf(library, "content://media/9999") == 10000, "Selected file identity survives sorting");
        library = TrackCatalog.merge(library, List.of(), Set.of("device"));
        check(library.size() == 1 && library.get(0).source.equals("manual"), "Device rescan replaces stale device entries and preserves manual imports");
        check(TrackCatalog.isMp3("Mixed Case.MP3", "application/octet-stream"), "Case-insensitive MP3 filename");
        check(TrackCatalog.isMp3("NoExtension", "audio/mpeg"), "MP3 MIME detection");
        check(!TrackCatalog.isMp3("notes.txt", "text/plain"), "Non-audio files excluded");
        check(!TrackCatalog.isMp3(null, null), "Null metadata handled");
        System.out.println("Native music catalog: " + checks + " checks passed (10,000 tracks, deduplication, rescans, ordering, and file types).");
    }
}
