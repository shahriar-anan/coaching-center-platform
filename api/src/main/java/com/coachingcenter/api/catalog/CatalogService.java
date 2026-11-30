package com.coachingcenter.api.catalog;

import java.math.BigDecimal;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.library.Book;
import com.coachingcenter.api.library.BookRepository;

@Service
public class CatalogService {

	private final BookRepository books;

	public CatalogService(BookRepository books) {
		this.books = books;
	}

	@Transactional(readOnly = true)
	public Page<BookSummary> listBooks(String query, UUID categoryId, Pageable pageable) {
		String q = normalizeQuery(query);
		return books.findCatalogBooks(q, categoryId, pageable).map(this::bookSummary);
	}

	@Transactional(readOnly = true)
	public BookDetail getBook(UUID id) {
		Book book = books.findCatalogBook(id).orElseThrow(this::notFound);
		return new BookDetail(book.getId(), book.getTitleEn(), book.getTitleBn(), book.getAuthor(), book.getDescription(),
				book.getPrice(), book.getCoverFileId());
	}

	private BookSummary bookSummary(Book book) {
		return new BookSummary(book.getId(), book.getTitleEn(), book.getTitleBn(), book.getAuthor(), book.getPrice(),
				book.getCoverFileId());
	}

	private static String normalizeQuery(String query) {
		return query == null ? "" : query.trim();
	}

	private ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	public record BookSummary(UUID id, String titleEn, String titleBn, String author, BigDecimal price, UUID coverFileId) {
	}

	public record BookDetail(UUID id, String titleEn, String titleBn, String author, String description,
			BigDecimal price, UUID coverFileId) {
	}

}
